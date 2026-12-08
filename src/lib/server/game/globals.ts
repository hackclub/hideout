import { and, asc, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, isUniqueViolation, schema } from '../db/index.js';
import { logAudit } from '../audit.js';
import * as github from '../services/github.js';
import { globalProblem } from '../../game/globals.js';
import { gameState } from './season.js';
import { GameError, callService, isDemoUrl } from './ships.js';
import type { SessionUser } from '../session.js';

const raccoon = alias(schema.users, 'raccoon');

export type GlobalInput = {
	name: string;
	description: string;
	repoUrl: string;
	demoUrl: string;
	active: boolean;
};

export async function allGlobals() {
	const rows = await db
		.select()
		.from(schema.globalTargets)
		.orderBy(desc(schema.globalTargets.active), asc(schema.globalTargets.name));
	const stats = await db
		.select({
			id: schema.bugs.globalId,
			fixes: sql<number>`count(*) filter (where ${schema.bugs.status} <> 'withdrawn')::int`,
			counted: sql<number>`count(*) filter (where ${schema.bugs.status} = 'accepted')::int`
		})
		.from(schema.bugs)
		.where(isNotNull(schema.bugs.globalId))
		.groupBy(schema.bugs.globalId);
	const joined = await db
		.select({ id: schema.assignments.globalId, n: sql<number>`count(*)::int` })
		.from(schema.assignments)
		.where(isNotNull(schema.assignments.globalId))
		.groupBy(schema.assignments.globalId);
	return rows.map((g) => ({
		...g,
		raccoons: joined.find((j) => j.id === g.id)?.n ?? 0,
		fixes: stats.find((s) => s.id === g.id)?.fixes ?? 0,
		counted: stats.find((s) => s.id === g.id)?.counted ?? 0
	}));
}

export async function saveGlobal(admin: SessionUser, id: number | null, input: GlobalInput) {
	const name = input.name.trim();
	if (name.length < 2 || name.length > 80)
		throw new GameError('Give it a name, up to 80 characters.');
	const description = input.description.trim();
	if (description.length > 500) throw new GameError('Keep the description under 500 characters.');
	const repo = github.parseRepo(input.repoUrl);
	if (!repo)
		throw new GameError('The repository should be a link like https://github.com/owner/repo.');
	const demoUrl = input.demoUrl.trim();
	if (demoUrl && !isDemoUrl(demoUrl))
		throw new GameError('The demo link should start with https://');
	const info = await callService('GitHub', () => github.repoInfo(repo));
	if (!info || info.private)
		throw new GameError("We couldn't find that repo on GitHub. Is it public?");

	const values = {
		name,
		description,
		repoUrl: `https://github.com/${info.full}`,
		demoUrl: demoUrl || null,
		active: input.active
	};
	let row;
	try {
		[row] = id
			? await db
					.update(schema.globalTargets)
					.set(values)
					.where(eq(schema.globalTargets.id, id))
					.returning()
			: await db.insert(schema.globalTargets).values(values).returning();
	} catch (e) {
		if (isUniqueViolation(e)) throw new GameError('That repo is already on the list.');
		throw e;
	}
	if (!row) throw new GameError('That global target was not found.');
	await logAudit(
		admin.id,
		id ? 'global.updated' : 'global.created',
		{ type: 'global', id: row.id },
		values
	);
	return row;
}

function byRepo(url: string) {
	return db
		.select()
		.from(schema.globalTargets)
		.where(sql`lower(${schema.globalTargets.repoUrl}) = ${url.toLowerCase()}`);
}

export async function pickGlobal(user: SessionUser, repoUrl: string) {
	const { round, config } = await gameState();
	if (!round || !['build', 'break'].includes(round.phase))
		throw new GameError('Global targets are open during the build round and break week.');
	if (!user.githubLogin) throw new GameError('Link your GitHub account in settings first.');
	const repo = github.parseRepo(repoUrl);
	if (!repo) throw new GameError('Paste a repo link like https://github.com/hackclub/hideout');
	const info = await callService('GitHub', () => github.repoInfo(repo));
	if (!info) throw new GameError("Couldn't find that repo on GitHub. Make sure it's public.");
	const url = `https://github.com/${info.full}`;

	let [g] = await byRepo(url);
	if (g && !g.active) throw new GameError("That repo isn't open as a global target.");
	if (info.owner === user.githubLogin.toLowerCase())
		throw new GameError("You can't pick your own repo.");
	if (!g) {
		const problem = globalProblem(info, user.githubLogin, config.globalMinStars);
		if (problem) throw new GameError(problem);
		await db
			.insert(schema.globalTargets)
			.values({
				name: info.full,
				description: info.description.slice(0, 500),
				repoUrl: url,
				demoUrl: info.homepage && isDemoUrl(info.homepage) ? info.homepage : null
			})
			.onConflictDoNothing();
		[g] = await byRepo(url);
		await logAudit(user.id, 'global.picked', { type: 'global', id: g.id }, { repoUrl: url });
	}

	await db
		.insert(schema.assignments)
		.values({ roundId: round.id, raccoonId: user.id, globalId: g.id })
		.onConflictDoNothing();
	const [a] = await db
		.select({ id: schema.assignments.id })
		.from(schema.assignments)
		.where(
			and(
				eq(schema.assignments.roundId, round.id),
				eq(schema.assignments.raccoonId, user.id),
				eq(schema.assignments.globalId, g.id)
			)
		);
	return a.id;
}

export async function globalFixQueue() {
	const rounds = await db
		.select({ id: schema.rounds.id })
		.from(schema.rounds)
		.where(eq(schema.rounds.status, 'open'));
	const open = rounds.map((r) => r.id);
	if (!open.length) return [];
	const rows = await db
		.select({
			bug: schema.bugs,
			global: {
				id: schema.globalTargets.id,
				name: schema.globalTargets.name,
				repoUrl: schema.globalTargets.repoUrl,
				demoUrl: schema.globalTargets.demoUrl
			},
			raccoon: { id: raccoon.id, name: raccoon.name, githubLogin: raccoon.githubLogin },
			round: { id: schema.rounds.id, number: schema.rounds.number },
			fork: {
				url: schema.assignments.forkUrl,
				demoUrl: schema.assignments.forkDemoUrl
			}
		})
		.from(schema.bugs)
		.innerJoin(schema.globalTargets, eq(schema.globalTargets.id, schema.bugs.globalId))
		.innerJoin(raccoon, eq(raccoon.id, schema.bugs.raccoonId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.bugs.roundId))
		.innerJoin(schema.assignments, eq(schema.assignments.id, schema.bugs.assignmentId))
		.where(and(eq(schema.bugs.status, 'waiting'), inArray(schema.bugs.roundId, open)))
		.orderBy(asc(schema.bugs.createdAt));
	const globalIds = [...new Set(rows.map((r) => r.global.id))];
	const others = globalIds.length
		? await db
				.select({
					id: schema.bugs.id,
					globalId: schema.bugs.globalId,
					roundId: schema.bugs.roundId,
					prUrl: schema.bugs.prUrl,
					prTitle: schema.bugs.prTitle,
					severity: schema.bugs.severity,
					status: schema.bugs.status,
					createdAt: schema.bugs.createdAt,
					raccoon: raccoon.name
				})
				.from(schema.bugs)
				.innerJoin(raccoon, eq(raccoon.id, schema.bugs.raccoonId))
				.where(
					and(
						inArray(schema.bugs.globalId, globalIds),
						inArray(schema.bugs.roundId, open),
						ne(schema.bugs.status, 'withdrawn')
					)
				)
				.orderBy(asc(schema.bugs.createdAt))
		: [];
	return rows.map((r) => ({
		...r,
		onFork: github.parsePr(r.bug.prUrl)?.repo.full !== github.parseRepo(r.global.repoUrl)?.full,
		others: others.filter(
			(o) => o.globalId === r.global.id && o.roundId === r.round.id && o.id !== r.bug.id
		)
	}));
}
