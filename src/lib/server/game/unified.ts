import { and, asc, eq, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, schema } from '../db/index.js';
import { config } from '../config.js';
import { now } from '../clock.js';
import { sendToUnified } from '../services/unified.js';
import { fixWindowStart } from '../../game/phase.js';
import {
	unifiedFields,
	overrideWarnings,
	unifiedFixFields,
	unifiedFixWarnings,
	unifiedWarnings,
	withOverrides,
	type Overrides,
	type UnifiedFixInput,
	type UnifiedInput
} from '../../game/unified.js';

const reviewer = alias(schema.users, 'reviewer');

export async function flushUnified(limit = 20) {
	const queued = await db
		.select()
		.from(schema.unifiedOutbox)
		.where(eq(schema.unifiedOutbox.state, 'queued'))
		.orderBy(asc(schema.unifiedOutbox.id))
		.limit(limit);
	for (const o of queued) {
		const fields = (await outboxPreview(o))?.fields;
		const result = fields
			? await sendToUnified(fields)
			: { ok: false as const, error: 'The ship or target for this row is gone.' };
		await db
			.update(schema.unifiedOutbox)
			.set(
				result.ok
					? { state: 'sent', sentAt: now(), error: null }
					: { state: 'error', error: result.error }
			)
			.where(eq(schema.unifiedOutbox.id, o.id));
	}
}

// Exactly what flushUnified sends for an outbox row, plus what looks off about it.
export async function outboxPreview(o: {
	shipId: number | null;
	assignmentId: number | null;
	overrides?: Overrides | null;
}) {
	const base = await baseFields(o);
	if (!base) return null;
	const fields = withOverrides(base.fields, o.overrides);
	return {
		computed: base.fields,
		fields,
		warnings: [...base.warnings, ...overrideWarnings(base.fields, fields)]
	};
}

async function baseFields(o: { shipId: number | null; assignmentId: number | null }) {
	if (o.assignmentId) {
		const input = await fixInput(o.assignmentId);
		return input && { fields: unifiedFixFields(input), warnings: unifiedFixWarnings(input) };
	}
	const input = o.shipId ? await shipInput(o.shipId) : null;
	return input && { fields: unifiedFields(input), warnings: unifiedWarnings(input) };
}

async function shipInput(shipId: number): Promise<UnifiedInput | null> {
	const [row] = await db
		.select({
			ship: schema.ships,
			user: schema.users,
			project: schema.projects,
			round: schema.rounds,
			season: schema.seasons,
			reviewer: { name: reviewer.name },
			qi: {
				features: schema.justifications.features,
				deflation: schema.justifications.deflation,
				notes: schema.justifications.notes
			}
		})
		.from(schema.ships)
		.innerJoin(schema.users, eq(schema.users.id, schema.ships.userId))
		.innerJoin(schema.projects, eq(schema.projects.id, schema.ships.projectId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId))
		.innerJoin(schema.seasons, eq(schema.seasons.id, schema.rounds.seasonId))
		.leftJoin(reviewer, eq(reviewer.id, schema.ships.reviewerId))
		.leftJoin(schema.justifications, eq(schema.justifications.shipId, schema.ships.id))
		.where(eq(schema.ships.id, shipId));
	return row ? { appUrl: config.appUrl, ...row } : null;
}

async function fixInput(assignmentId: number): Promise<UnifiedFixInput | null> {
	const [row] = await db
		.select({
			a: schema.assignments,
			ship: schema.ships,
			project: { name: schema.projects.name },
			global: schema.globalTargets,
			user: schema.users,
			round: schema.rounds,
			season: schema.seasons,
			reviewer: { name: reviewer.name },
			qi: {
				features: schema.justifications.features,
				deflation: schema.justifications.deflation,
				notes: schema.justifications.notes
			}
		})
		.from(schema.assignments)
		.leftJoin(schema.ships, eq(schema.ships.id, schema.assignments.shipId))
		.leftJoin(schema.projects, eq(schema.projects.id, schema.ships.projectId))
		.leftJoin(schema.globalTargets, eq(schema.globalTargets.id, schema.assignments.globalId))
		.innerJoin(schema.users, eq(schema.users.id, schema.assignments.raccoonId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.assignments.roundId))
		.innerJoin(schema.seasons, eq(schema.seasons.id, schema.rounds.seasonId))
		.leftJoin(reviewer, eq(reviewer.id, schema.assignments.hoursReviewerId))
		.leftJoin(schema.justifications, eq(schema.justifications.assignmentId, schema.assignments.id))
		.where(eq(schema.assignments.id, assignmentId));
	if (!row?.a.forkUrl || !row.a.forkDemoUrl) return null;
	const { a, ship, project, global } = row;
	const target =
		ship && project
			? { shipId: ship.id, name: project.name, repoUrl: ship.repoUrl, commitSha: ship.commitSha }
			: global
				? { shipId: null, name: global.name, repoUrl: global.repoUrl, commitSha: null }
				: null;
	if (!target) return null;
	const prs = await db
		.select({ url: schema.bugs.prUrl, title: schema.bugs.prTitle, status: schema.bugs.status })
		.from(schema.bugs)
		.where(and(eq(schema.bugs.assignmentId, a.id), ne(schema.bugs.status, 'withdrawn')))
		.orderBy(asc(schema.bugs.createdAt));
	return {
		appUrl: config.appUrl,
		fix: {
			assignmentId: a.id,
			forkUrl: a.forkUrl!,
			demoUrl: a.forkDemoUrl!,
			screenshotUrl: a.forkScreenshotUrl,
			hackatimeProject: a.hackatimeProject ?? '',
			note: a.note ?? '',
			hoursFrom: fixWindowStart(row.round, !!global, a.createdAt),
			claimedHours: a.claimedHours ?? 0,
			approvedHours: a.approvedHours ?? 0,
			reviewNote: a.hoursNote,
			reviewedAt: a.hoursReviewedAt
		},
		qi: row.qi,
		target,
		prs,
		user: row.user,
		season: row.season,
		round: row.round,
		reviewer: row.reviewer
	};
}
