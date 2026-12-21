import { eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { db, schema, type Tx } from '../db/index.js';
import { now } from '../clock.js';
import * as telescreen from '../services/telescreen.js';
import { fixWindowStart } from '../../game/phase.js';
import {
	fixSubmission,
	shipSubmission,
	telescreenFields,
	type TelescreenProject,
	type TelescreenRow
} from '../../game/telescreen.js';

const t = schema.telescreenReviews;

export async function queueTelescreen(
	target: { shipId: number } | { assignmentId: number },
	tx: Tx | typeof db = db
) {
	await tx.insert(t).values(target).onConflictDoNothing();
}

export async function flushTelescreen() {
	if (!telescreen.enabled()) return;
	const unsent = await db.select().from(t).where(isNull(t.projectId)).limit(20);
	for (const row of unsent) {
		try {
			const body = row.shipId ? await shipBody(row.shipId) : await fixBody(row.assignmentId!);
			if (!body) throw new Error('No Slack or Hackatime id to send.');
			const { id } = await telescreen.submit(body);
			await db.update(t).set({ projectId: id, error: null }).where(eq(t.id, row.id));
		} catch (e) {
			const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
			await db.update(t).set({ error }).where(eq(t.id, row.id));
		}
	}
	const sent = await db
		.select({ id: t.id, projectId: t.projectId })
		.from(t)
		.where(isNotNull(t.projectId));
	if (!sent.length) return;
	const byId = new Map((await telescreen.allProjects()).map((p) => [p.id, p]));
	for (const row of sent) {
		const p = byId.get(row.projectId!);
		if (p) await save(row.id, p);
	}
}

export async function refreshTelescreen(projectId: string) {
	const [row] = await db.select({ id: t.id }).from(t).where(eq(t.projectId, projectId));
	if (row) await save(row.id, await telescreen.project(projectId));
}

async function save(id: number, p: TelescreenProject) {
	await db
		.update(t)
		.set({ ...telescreenFields(p), syncedAt: now() })
		.where(eq(t.id, id));
}

function toRow(r: typeof t.$inferSelect): TelescreenRow {
	return {
		sent: r.projectId !== null,
		state: r.state,
		result: r.result,
		note: r.note,
		deductHours: r.deductHours,
		creditedHours: r.creditedHours,
		error: r.error
	};
}

export async function shipTelescreen(shipId: number) {
	const [row] = await db.select().from(t).where(eq(t.shipId, shipId));
	return row ? toRow(row) : null;
}

export async function fixTelescreen(assignmentIds: number[]) {
	if (!assignmentIds.length) return new Map<number, TelescreenRow>();
	const rows = await db.select().from(t).where(inArray(t.assignmentId, assignmentIds));
	return new Map(rows.map((r) => [r.assignmentId!, toRow(r)]));
}

async function shipBody(shipId: number) {
	const [r] = await db
		.select({
			ship: schema.ships,
			name: schema.projects.name,
			slackId: schema.users.slackId,
			hackatimeUserId: schema.users.hackatimeUserId,
			buildStartsAt: schema.rounds.buildStartsAt
		})
		.from(schema.ships)
		.innerJoin(schema.projects, eq(schema.projects.id, schema.ships.projectId))
		.innerJoin(schema.users, eq(schema.users.id, schema.ships.userId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId))
		.where(eq(schema.ships.id, shipId));
	if (!r) throw new Error('The ship is gone.');
	return shipSubmission({
		ship: r.ship,
		name: r.name,
		user: { slackId: r.slackId, hackatimeUserId: r.hackatimeUserId },
		buildStartsAt: r.buildStartsAt
	});
}

async function fixBody(assignmentId: number) {
	const [r] = await db
		.select({
			a: schema.assignments,
			project: schema.projects.name,
			global: schema.globalTargets.name,
			slackId: schema.users.slackId,
			hackatimeUserId: schema.users.hackatimeUserId,
			round: schema.rounds
		})
		.from(schema.assignments)
		.leftJoin(schema.ships, eq(schema.ships.id, schema.assignments.shipId))
		.leftJoin(schema.projects, eq(schema.projects.id, schema.ships.projectId))
		.leftJoin(schema.globalTargets, eq(schema.globalTargets.id, schema.assignments.globalId))
		.innerJoin(schema.users, eq(schema.users.id, schema.assignments.raccoonId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.assignments.roundId))
		.where(eq(schema.assignments.id, assignmentId));
	if (!r?.a.forkUrl || !r.a.hackatimeProject) throw new Error('The fix claim is gone.');
	return fixSubmission({
		assignmentId,
		target: r.global ?? r.project ?? 'Target',
		forkUrl: r.a.forkUrl,
		demoUrl: r.a.forkDemoUrl,
		hackatimeProject: r.a.hackatimeProject,
		user: { slackId: r.slackId, hackatimeUserId: r.hackatimeUserId },
		from: fixWindowStart(r.round, r.a.globalId !== null, r.a.createdAt),
		until: r.round.breakEndsAt
	});
}
