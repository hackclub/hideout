import { and, desc, eq, getTableColumns, inArray, ne, sql } from 'drizzle-orm';
import { db, isUniqueViolation, schema } from '../db/index.js';
import { now } from '../clock.js';
import { logAudit } from '../audit.js';
import { notify } from '../notify.js';
import { announceShip } from '../announce.js';
import { payReferral } from '../invites.js';
import * as github from '../services/github.js';
import * as hackatime from '../services/hackatime.js';
import * as kairos from '../services/kairos.js';
import * as storage from '../services/storage.js';
import { gameState, lockUser, roundById } from './season.js';
import { ladderProblem, sharedHackatime } from '../../game/ladder.js';
import { hoursStart, type CountedWindow } from '../../game/hoursWindow.js';
import { flatShipIds, pickedFlatQuest, shipQuests, syncQuestPicks } from './quests.js';
import { queueTelescreen } from './telescreen.js';
import { goalProgress, loseGoal, markGoalShipped, reopenGoal, settleGoal } from './goals.js';
import type { SessionUser } from '../session.js';

export class GameError extends Error {}

export async function callService<T>(service: string, fn: () => Promise<T>) {
	try {
		return await fn();
	} catch (e) {
		console.error(e);
		throw new GameError(`${service} didn't respond. Try again in a minute.`);
	}
}

const MAX_SCREENSHOT_MB = 5;
export const SCREENSHOTS = 2;

export type ProjectInput = {
	name: string;
	description: string;
	repoUrl: string;
	demoUrl: string;
	hackatimeProjects: string[];
	kairosProjects: string[];
	isUpdate: boolean;
	updateDescription: string;
	screenshots: (File | null)[];
	quests?: number[];
};

type Ship = typeof schema.ships.$inferSelect;

export function isDemoUrl(url: string) {
	return /^https?:\/\//.test(url.trim());
}

export function isLocked(ship: Pick<Ship, 'status'> | null) {
	return Boolean(ship && ship.status !== 'changes');
}

const { kairosExemptNote, kairosExemptBy: _, ...projectColumns } = getTableColumns(schema.projects);

function projectRows() {
	return db
		.select({
			project: {
				...projectColumns,
				kairosExempt: sql<boolean>`${kairosExemptNote} is not null`
			},
			ship: schema.ships,
			round: { number: schema.rounds.number }
		})
		.from(schema.projects)
		.leftJoin(schema.ships, eq(schema.ships.projectId, schema.projects.id))
		.leftJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId));
}

export async function myProjects(userId: number) {
	return projectRows().where(eq(schema.projects.ownerId, userId)).orderBy(desc(schema.projects.id));
}

export async function projectFor(userId: number, projectId: number) {
	if (!Number.isInteger(projectId)) return null;
	const [row] = await projectRows().where(
		and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, userId))
	);
	return row ?? null;
}

export async function shipsIn(userId: number, roundIds: number[]) {
	if (!roundIds.length) return [];
	return db
		.select()
		.from(schema.ships)
		.where(and(eq(schema.ships.userId, userId), inArray(schema.ships.roundId, roundIds)));
}

function checkName(raw: string) {
	const name = raw.trim();
	if (name.length < 2 || name.length > 60)
		throw new GameError('Give your project a name (2-60 characters).');
	return name;
}

export async function createProject(user: SessionUser, name: string) {
	const [project] = await db
		.insert(schema.projects)
		.values({ ownerId: user.id, name: checkName(name) })
		.returning();
	await logAudit(user.id, 'project.created', { type: 'project', id: project.id });
	return project;
}

export function projectFields(input: Omit<ProjectInput, 'isUpdate' | 'screenshots'>) {
	const name = checkName(input.name);
	const repoUrl = input.repoUrl.trim();
	const repo = repoUrl ? github.parseRepo(repoUrl) : null;
	if (repoUrl && !repo)
		throw new GameError(
			'Repo must be a public GitHub link like https://github.com/you/project.'
		);
	const demoUrl = input.demoUrl.trim();
	if (demoUrl && !isDemoUrl(demoUrl))
		throw new GameError('The demo link should start with https://');
	const description = input.description.trim();
	if (description.length > 1000) throw new GameError('Keep the description under 1000 characters.');
	if (input.hackatimeProjects.length > 20 || input.hackatimeProjects.some((p) => p.length > 200))
		throw new GameError('Pick up to 20 Hackatime projects.');
	if (input.kairosProjects.length > 20 || input.kairosProjects.some((p) => p.length > 200))
		throw new GameError('Pick up to 20 Kairos projects.');
	const update = input.updateDescription.trim();
	if (update.length > 1000) throw new GameError("Keep what's new under 1000 characters.");
	return {
		name,
		description,
		repoUrl: repo ? `https://github.com/${repo.owner}/${repo.repo}` : null,
		demoUrl: demoUrl || null,
		hackatimeProjects: [...new Set(input.hackatimeProjects)],
		kairosProjects: [...new Set(input.kairosProjects)],
		updateDescription: update || null
	};
}

export async function saveScreenshots(files: (File | null)[]) {
	const uploads = await Promise.all(
		files.slice(0, SCREENSHOTS).map((f) => (f ? screenshotBytes(f) : null))
	);
	return Promise.all(uploads.map((b) => (b ? storage.saveImage(b) : null)));
}

export async function saveProject(user: SessionUser, projectId: number, input: ProjectInput) {
	const fields = projectFields({
		...input,
		updateDescription: input.isUpdate ? input.updateDescription : ''
	});

	const row = await projectFor(user.id, projectId);
	if (!row) throw new GameError('Project not found.');
	if (isLocked(row.ship)) throw new GameError("This project is already shipped, so it can't be edited.");

	const saved = await saveScreenshots(input.screenshots);

	return db.transaction(async (tx) => {
		await lockUser(tx, user.id);
		const [shipped] = await tx
			.select({ status: schema.ships.status })
			.from(schema.ships)
			.where(eq(schema.ships.projectId, projectId));
		if (isLocked(shipped ?? null))
			throw new GameError("This project is already shipped, so it can't be edited.");
		const [current] = await tx
			.select({ screenshots: schema.projects.screenshots })
			.from(schema.projects)
			.where(eq(schema.projects.id, projectId));
		const screenshots = Array.from(
			{ length: SCREENSHOTS },
			(_, i) => saved[i] ?? current.screenshots[i] ?? null
		).filter((url): url is string => Boolean(url));
		const [project] = await tx
			.update(schema.projects)
			.set({ ...fields, screenshots, updatedAt: now() })
			.where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, user.id)))
			.returning();
		return project;
	});
}

export async function deleteProject(actor: SessionUser, projectId: number, asAdmin = false) {
	if (!Number.isInteger(projectId)) throw new GameError('Project not found.');
	await db.transaction(async (tx) => {
		if (!asAdmin) await lockUser(tx, actor.id);
		const [p] = await tx
			.select({ name: schema.projects.name, ownerId: schema.projects.ownerId })
			.from(schema.projects)
			.where(eq(schema.projects.id, projectId))
			.for('update');
		if (!p || (!asAdmin && p.ownerId !== actor.id)) throw new GameError('Project not found.');
		const [s] = await tx
			.select({ id: schema.ships.id })
			.from(schema.ships)
			.where(eq(schema.ships.projectId, projectId));
		if (s) throw new GameError("This project was already shipped, so it can't be deleted.");
		const [goal] = await tx
			.select({ id: schema.goals.id })
			.from(schema.goals)
			.where(and(eq(schema.goals.projectId, projectId), eq(schema.goals.status, 'open')));
		if (goal) throw new GameError("This project has an open goal, so it can't be deleted.");
		await tx.delete(schema.projects).where(eq(schema.projects.id, projectId));
		await logAudit(actor.id, 'project.deleted', { type: 'project', id: projectId }, p, tx);
	});
}

export async function shipHoursStart(
	userId: number,
	shipId: number | null,
	names: string[],
	seasonStart: Date
) {
	if (!names.length) return seasonStart;
	const ships = await db
		.select({
			id: schema.ships.id,
			projects: schema.ships.hackatimeProjects,
			end: schema.ships.createdAt
		})
		.from(schema.ships)
		.where(and(eq(schema.ships.userId, userId), ne(schema.ships.status, 'rejected')));
	const claims = await db
		.select({ project: schema.assignments.hackatimeProject, end: schema.rounds.breakEndsAt })
		.from(schema.assignments)
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.assignments.roundId))
		.where(
			and(
				eq(schema.assignments.raccoonId, userId),
				inArray(schema.assignments.hackatimeProject, names),
				inArray(schema.assignments.hoursStatus, ['pending', 'approved'])
			)
		);
	const at = now();
	const earlier: CountedWindow[] = [
		...ships.filter((s) => s.id !== shipId),
		...claims.map((c) => ({ projects: [c.project!], end: c.end < at ? c.end : at }))
	];
	return hoursStart(seasonStart, names, earlier);
}

export async function shipProject(user: SessionUser, projectId: number, input: ProjectInput) {
	const project = await saveProject(user, projectId, input);
	const [prior] = await db
		.select({ id: schema.ships.id, roundId: schema.ships.roundId, status: schema.ships.status })
		.from(schema.ships)
		.where(eq(schema.ships.projectId, project.id));
	const again = prior?.status === 'changes';
	const state = again ? await roundById(prior.roundId) : await gameState();
	const round = state?.round ?? null;
	if (again) {
		if (!round || !['build', 'break', 'scoring'].includes(round.phase))
			throw new GameError(
				"That round is over, so you can't reship this one. Start a new project next season and tick the update box."
			);
	} else if (!round || round.phase !== 'build')
		throw new GameError('You can only ship during the build round.');
	const { config, season } = state!;
	if (!user.githubLogin) throw new GameError('Link your GitHub account in settings first.');
	if (!hackatime.isConnected(user)) throw new GameError('Connect Hackatime in settings first.');
	if (!user.address)
		throw new GameError('Add your address on Hack Club Auth, then refresh it in settings.');
	if (!user.birthday)
		throw new GameError('Add your birthday on Hack Club Auth, then refresh it in settings.');

	const repo = project.repoUrl ? github.parseRepo(project.repoUrl) : null;
	if (!repo)
		throw new GameError('Add a public GitHub repo link like https://github.com/you/project.');
	if (!project.description) throw new GameError('Add a short description of your project.');
	if (!project.demoUrl) throw new GameError('Add a demo link.');
	if (project.screenshots.length < SCREENSHOTS)
		throw new GameError(`Add ${SCREENSHOTS} screenshots of your project.`);
	if (!project.hackatimeProjects.length)
		throw new GameError('Pick at least one Hackatime project.');
	if (kairos.enabled() && !project.kairosProjects.length && !project.kairosExemptNote)
		throw new GameError('Pick at least one Kairos project.');
	if ((input.quests?.length ?? 0) > 1) throw new GameError('You can only pick one quest per project.');
	if (input.isUpdate && !project.updateDescription)
		throw new GameError("Say what's new since you ticked the update box.");

	const sha = await callService('GitHub', () => github.headSha(repo));
	if (!sha) throw new GameError("Couldn't find that repo on GitHub. Make sure it's public.");

	const hoursFrom = await shipHoursStart(
		user.id,
		prior?.id ?? null,
		project.hackatimeProjects,
		season!.startsAt
	);
	const claimedHours = await callService('Hackatime', () =>
		hackatime.hoursFor(user, project.hackatimeProjects, hoursFrom, now())
	);
	if (claimedHours <= 0)
		throw new GameError('Those Hackatime projects have no new time logged yet.');
	const goal = await callService('Hackatime', () =>
		goalProgress(user, project.id, project.hackatimeProjects, hoursFrom)
	);
	if (goal && goal.tracked < goal.hours)
		throw new GameError(
			`You've tracked ${goal.tracked}h of ${goal.hours}h since setting the goal. Keep going, or drop the goal to ship now.`
		);

	try {
		const ship = await db.transaction(async (tx) => {
			await lockUser(tx, user.id);
			const [existing] = await tx
				.select()
				.from(schema.ships)
				.where(eq(schema.ships.projectId, project.id));
			if (existing && existing.status !== 'changes')
				throw new GameError('This project is already shipped.');
			if (existing && existing.roundId !== round.id)
				throw new GameError('Refresh the page and try again.');
			const others = (
				await tx
					.select()
					.from(schema.ships)
					.where(
						and(
							eq(schema.ships.userId, user.id),
							eq(schema.ships.roundId, round.id),
							ne(schema.ships.status, 'rejected')
						)
					)
			).filter((s) => s.id !== existing?.id);
			const clash = sharedHackatime(
				others.map((s) => s.hackatimeProjects),
				project.hackatimeProjects
			);
			if (clash.length)
				throw new GameError(
					`${clash.join(', ')} is already used on another ship this round. Each Hackatime project can only count once.`
				);
			const flat = await pickedFlatQuest(tx, user.id, existing?.id ?? null, input.quests ?? []);
			if (flat?.used)
				throw new GameError(`You already used the ${flat.title} quest on another project.`);
			if (flat) {
				if (flat.minHours !== null && claimedHours < flat.minHours)
					throw new GameError(
						`The ${flat.title} quest needs at least ${flat.minHours} hours. This one has ${claimedHours}h.`
					);
			} else {
				const flatOthers = await flatShipIds(others.map((s) => s.id), tx);
				const problem = ladderProblem(
					config.shipMinHours,
					others.filter((s) => !flatOthers.has(s.id)).map((s) => s.claimedHours),
					claimedHours
				);
				if (problem) throw new GameError(problem);
			}

			const shipValues = {
				projectId: project.id,
				userId: user.id,
				roundId: round.id,
				repoUrl: `https://github.com/${repo.owner}/${repo.repo}`,
				demoUrl: project.demoUrl,
				commitSha: sha,
				screenshots: project.screenshots,
				hackatimeProjects: project.hackatimeProjects,
				kairosProjects: project.kairosProjects,
				claimedHours,
				hoursFrom,
				status: 'pending' as const,
				createdAt: now()
			};
			let saved;
			if (existing) {
				[saved] = await tx
					.update(schema.ships)
					.set(shipValues)
					.where(eq(schema.ships.id, existing.id))
					.returning();
			} else {
				[saved] = await tx.insert(schema.ships).values(shipValues).returning();
			}
			await syncQuestPicks(tx, saved.id, user.id, input.quests ?? []);
			if (goal) await markGoalShipped(tx, goal, saved.id);
			await queueTelescreen({ shipId: saved.id }, tx);
			await logAudit(
				user.id,
				existing ? 'ship.reshipped' : 'ship.created',
				{ type: 'ship', id: saved.id },
				{ sha },
				tx
			);
			return saved;
		});
		if (!prior) announceShip(user, { ...project, demoUrl: project.demoUrl }, ship);
		return ship;
	} catch (e) {
		if (isUniqueViolation(e)) throw new GameError('This project is already shipped.');
		throw e;
	}
}

export async function screenshotBytes(file: File) {
	if (file.size > MAX_SCREENSHOT_MB * 1024 * 1024)
		throw new GameError(`Screenshot is too big (max ${MAX_SCREENSHOT_MB}MB).`);
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (!storage.imageType(bytes))
		throw new GameError('Screenshots must be PNG, JPEG, or WebP.');
	return bytes;
}

export type ReviewInput = {
	decision: 'approved' | 'changes' | 'rejected';
	tier: number | null;
	approvedHours: number | null;
	note: string;
	qi: QiInput;
	quests?: Record<number, 'approved' | 'rejected'>;
};

export type QiInput = { features: string; deflation: string; notes: string };

export async function shipJustification(shipId: number) {
	const [row] = await db
		.select()
		.from(schema.justifications)
		.where(eq(schema.justifications.shipId, shipId));
	return row ?? null;
}

// Blank fields keep what was saved before, so the tier fix form (which sends none) changes nothing.
export function settleQi(
	input: QiInput,
	kept: QiInput | null | undefined,
	deflated: boolean,
	needsFeatures = true
): QiInput {
	const pick = (k: keyof QiInput, max: number) =>
		(input[k].trim() || kept?.[k] || '').slice(0, max);
	const qi = {
		features: pick('features', 2000),
		deflation: deflated ? pick('deflation', 2000) : '',
		notes: pick('notes', 5000)
	};
	if (needsFeatures && !qi.features)
		throw new GameError('Write the technical features for QI before approving.');
	if (deflated && !qi.deflation)
		throw new GameError('You lowered the hours, so say why in the deflation reason.');
	if (!qi.notes) throw new GameError('Write the justification for QI before approving.');
	return qi;
}

export async function reviewShip(reviewer: SessionUser, shipId: number, input: ReviewInput) {
	return db.transaction(async (tx) => {
		const [s] = await tx
			.select()
			.from(schema.ships)
			.where(eq(schema.ships.id, shipId))
			.for('update');
		if (!s) throw new GameError('Ship not found.');
		if (s.userId === reviewer.id && reviewer.role !== 'admin')
			throw new GameError("You can't review your own ship.");
		if (s.status === 'approved' && input.decision !== 'approved')
			throw new GameError('This ship is already approved. Ask an admin to undo it.');
		const [round] = await tx.select().from(schema.rounds).where(eq(schema.rounds.id, s.roundId));
		if (s.status === 'approved' && round?.status === 'closed')
			throw new GameError('That round is closed and paid, so this ship can no longer change.');
		if (input.decision !== 'approved' && !input.note.trim())
			throw new GameError('Write a note so they know what to fix.');

		if (input.decision === 'approved') {
			if (!input.tier || input.tier < 1 || input.tier > 3)
				throw new GameError('Pick a tier (1-3).');
			const hours = input.approvedHours ?? 0;
			if (hours < 0 || hours > s.claimedHours)
				throw new GameError(`Approved hours must be 0 to ${s.claimedHours}.`);
			const [kept] = await tx
				.select()
				.from(schema.justifications)
				.where(eq(schema.justifications.shipId, shipId));
			const qi = settleQi(input.qi, kept, hours < s.claimedHours);
			const entries = await shipQuests(shipId, tx);
			// A flat quest has nothing to judge on its own, so it goes with the ship.
			const flat = entries.find((e) => e.flatAcornsPerHour !== null);
			const decisions = { ...input.quests, ...(flat && { [flat.questId]: 'approved' as const }) };
			const missing = entries.find((e) => e.status === 'pending' && !decisions[e.questId]);
			if (missing) throw new GameError(`Approve or reject the "${missing.title}" quest.`);
			await tx
				.insert(schema.justifications)
				.values({ shipId, ...qi })
				.onConflictDoUpdate({
					target: schema.justifications.shipId,
					set: { ...qi, updatedAt: now() }
				});

			await tx
				.update(schema.ships)
				.set({
					status: 'approved',
					tier: input.tier,
					approvedHours: hours,
					reviewerId: reviewer.id,
					// The fix form on an approved ship has no note box, so keep the one the maker already has.
					reviewNote: input.note.trim() || (s.status === 'approved' ? s.reviewNote : null),
					reviewedAt: now()
				})
				.where(eq(schema.ships.id, shipId));
			const { config } = (await roundById(s.roundId))!;
			const rate = flat?.flatAcornsPerHour ?? config.baseAcornsPerHour;
			const amount = Math.round(hours * rate * 100) / 100;
			await tx
				.insert(schema.ledger)
				.values({
					userId: s.userId,
					amount,
					reason: flat ? 'flat_hours' : 'build_hours',
					roundId: s.roundId,
					refType: 'ship',
					refId: s.id,
					actorId: reviewer.id
				})
				.onConflictDoUpdate({
					target: [schema.ledger.reason, schema.ledger.refType, schema.ledger.refId],
					set: { amount, actorId: reviewer.id }
				});
			const goalPaid = await settleGoal(tx, s, hours, reviewer.id);
			await tx
				.insert(schema.unifiedOutbox)
				.values({ shipId: s.id, state: 'waiting' })
				.onConflictDoUpdate({
					target: schema.unifiedOutbox.shipId,
					set: { state: 'waiting', error: null }
				});
			for (const e of entries) {
				const decided = decisions[e.questId];
				if (!decided || decided === e.status) continue;
				await tx
					.update(schema.questEntries)
					.set({ status: decided, reviewerId: reviewer.id, reviewedAt: now() })
					.where(eq(schema.questEntries.id, e.id));
				if (decided === 'approved' && e !== flat) {
					const unlocked = await tx
						.select({ name: schema.items.name })
						.from(schema.items)
						.where(and(eq(schema.items.questId, e.questId), eq(schema.items.active, true)));
					await notify(
						s.userId,
						{
							kind: 'quest.approved',
							title: `Quest approved: ${e.title}`,
							body: unlocked.length
								? `Unlocked in the shop: ${unlocked.map((i) => i.name).join(', ')} (still costs acorns).`
								: 'Nice work!',
							link: '/shop',
							dedupeKey: `quest.approved.${e.id}`
						},
						tx
					);
				}
			}
			const bonus = s.status === 'approved' ? 0 : await payReferral(tx, s, reviewer.id);
			const unchanged =
				s.status === 'approved' && s.tier === input.tier && s.approvedHours === hours;
			if (!unchanged)
				await notify(
					s.userId,
					{
						kind: 'ship.approved',
						title:
							s.status === 'approved'
								? 'Your project review was updated'
								: 'Your project is approved!',
						body: `Tier ${input.tier}, ${hours}h approved (+${amount} acorns).${bonus ? ` Plus +${bonus} bonus acorns from your invite!` : ''}${goalPaid ? ` You hit your goal, so you also get ${goalPaid} acorns (stake included).` : ''}`,
						link: `/projects/${s.projectId}`,
						dedupeKey: s.status === 'approved' ? undefined : `ship.approved.${s.id}`
					},
					tx
				);
		} else {
			if (input.decision === 'rejected')
				await tx
					.update(schema.questEntries)
					.set({ status: 'rejected', reviewerId: reviewer.id, reviewedAt: now() })
					.where(
						and(eq(schema.questEntries.shipId, shipId), eq(schema.questEntries.status, 'pending'))
					);
			await tx
				.update(schema.ships)
				.set({
					status: input.decision,
					reviewerId: reviewer.id,
					reviewNote: input.note.trim(),
					reviewedAt: now()
				})
				.where(eq(schema.ships.id, shipId));
			await notify(
				s.userId,
				{
					kind: `ship.${input.decision}`,
					title:
						input.decision === 'changes'
							? 'Your project needs a few tweaks'
							: 'Your project was not accepted :(',
					body: input.note.trim(),
					link: `/projects/${s.projectId}`
				},
				tx
			);
			if (input.decision === 'rejected') await loseGoal(tx, shipId);
			else await reopenGoal(tx, shipId);
		}
		await logAudit(
			reviewer.id,
			`ship.${input.decision}`,
			{ type: 'ship', id: shipId },
			{ ...input },
			tx
		);
	});
}
