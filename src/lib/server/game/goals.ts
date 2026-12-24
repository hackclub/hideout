import { and, desc, eq, gt, inArray, lte } from 'drizzle-orm';
import { db, isUniqueViolation, schema, type Tx } from '../db/index.js';
import { now } from '../clock.js';
import { logAudit } from '../audit.js';
import { notify } from '../notify.js';
import { announceGoal } from '../announce.js';
import * as hackatime from '../services/hackatime.js';
import { balance, gameState, lockUser } from './season.js';
import { GameError } from './ships.js';
import {
	GOAL_MIN_HOURS,
	GOAL_MIN_STAKE,
	GOAL_TIERS,
	goalBonus,
	goalDays,
	goalDeadline,
	goalMultiplier,
	maxStake
} from '../../game/goals.js';
import { etDay } from '../../game/time.js';
import type { SessionUser } from '../session.js';

type Goal = typeof schema.goals.$inferSelect;

// Hackatime can take a while to answer, so a ship sent right before the deadline gets to finish.
const GRACE_MS = 5 * 60e3;

export async function myGoals(userId: number) {
	return db
		.select({ goal: schema.goals, project: { name: schema.projects.name } })
		.from(schema.goals)
		.innerJoin(schema.projects, eq(schema.projects.id, schema.goals.projectId))
		.where(eq(schema.goals.userId, userId))
		.orderBy(desc(schema.goals.id));
}

export async function openGoalFor(projectId: number): Promise<Goal | null> {
	const [goal] = await db
		.select()
		.from(schema.goals)
		.where(and(eq(schema.goals.projectId, projectId), eq(schema.goals.status, 'open')));
	return goal ?? null;
}

export async function setGoal(
	user: SessionUser,
	projectId: number,
	input: { hours: number; by: string; stake: number }
) {
	const { round } = await gameState();
	if (!round || round.phase !== 'build')
		throw new GameError('You can only set a goal during the build round.');
	if (!Number.isInteger(projectId)) throw new GameError('Pick a project.');
	if (!hackatime.isConnected(user)) throw new GameError('Connect Hackatime in settings first.');

	const { hours, by, stake } = input;
	const at = now();
	const deadline = goalDeadline(by);
	if (Number.isNaN(deadline.getTime()) || deadline <= at)
		throw new GameError('Pick a day from today on.');
	if (deadline > round.breakStartsAt)
		throw new GameError('Goals have to end before the build round does.');
	if (!Number.isInteger(hours) || hours < GOAL_MIN_HOURS)
		throw new GameError(`Goals need at least ${GOAL_MIN_HOURS} hours, in whole hours.`);
	if (hours > (deadline.getTime() - at.getTime()) / 36e5)
		throw new GameError("There isn't enough time left for that many hours.");
	const multiplier = goalMultiplier(hours, goalDays(etDay(at), by));
	if (!multiplier)
		throw new GameError(
			`Goals need at least ${GOAL_TIERS.at(-1)!.perDay} hours a day. Add hours or pick an earlier day.`
		);
	const max = maxStake(hours);
	if (!Number.isInteger(stake) || stake < GOAL_MIN_STAKE || stake > max)
		throw new GameError(`For ${hours} hours you can stake ${GOAL_MIN_STAKE} to ${max} acorns.`);

	try {
		const { goal, name } = await db.transaction(async (tx) => {
			await lockUser(tx, user.id);
			const [project] = await tx
				.select({ id: schema.projects.id, name: schema.projects.name, shipId: schema.ships.id })
				.from(schema.projects)
				.leftJoin(schema.ships, eq(schema.ships.projectId, schema.projects.id))
				.where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, user.id)));
			if (!project) throw new GameError('Project not found.');
			if (project.shipId) throw new GameError('This project is already shipped.');
			const have = await balance(user.id, tx);
			if (have < stake)
				throw new GameError(`You need ${stake} acorns, and you have ${Math.floor(have)}.`);
			const [goal] = await tx
				.insert(schema.goals)
				.values({ userId: user.id, projectId, hours, stake, multiplier, deadline, createdAt: at })
				.returning();
			await tx.insert(schema.ledger).values({
				userId: user.id,
				amount: -stake,
				reason: 'goal_stake',
				refType: 'goal',
				refId: goal.id
			});
			await logAudit(user.id, 'goal.set', { type: 'goal', id: goal.id }, { hours, by, stake }, tx);
			return { goal, name: project.name };
		});
		announceGoal(user, name, goal);
		return goal;
	} catch (e) {
		if (isUniqueViolation(e))
			throw new GameError('You already have an open goal. Finish or drop it first.');
		throw e;
	}
}

export async function dropGoal(user: SessionUser, goalId: number) {
	const [goal] = await db
		.update(schema.goals)
		.set({ status: 'cancelled', settledAt: now() })
		.where(
			and(
				eq(schema.goals.id, goalId),
				eq(schema.goals.userId, user.id),
				eq(schema.goals.status, 'open')
			)
		)
		.returning({ id: schema.goals.id });
	if (!goal) throw new GameError("That goal isn't open anymore.");
	await logAudit(user.id, 'goal.dropped', { type: 'goal', id: goal.id });
}

// Only time logged after the goal was set counts, and never time an earlier ship already used.
export async function goalProgress(
	user: SessionUser,
	projectId: number,
	names: string[],
	hoursFrom: Date
) {
	const at = now();
	const [goal] = await db
		.select()
		.from(schema.goals)
		.where(
			and(
				eq(schema.goals.projectId, projectId),
				eq(schema.goals.userId, user.id),
				eq(schema.goals.status, 'open'),
				gt(schema.goals.deadline, at)
			)
		);
	if (!goal) return null;
	const from = goal.createdAt > hoursFrom ? goal.createdAt : hoursFrom;
	return { ...goal, tracked: await hackatime.hoursFor(user, names, from, at) };
}

export async function markGoalShipped(tx: Tx, goal: Goal & { tracked: number }, shipId: number) {
	await tx
		.update(schema.goals)
		.set({ status: 'shipped', shipId, trackedHours: goal.tracked, shippedAt: now() })
		.where(and(eq(schema.goals.id, goal.id), eq(schema.goals.status, 'open')));
}

export async function settleGoal(
	tx: Tx,
	ship: { id: number; claimedHours: number },
	approvedHours: number,
	actorId: number | null
) {
	const [goal] = await tx
		.select()
		.from(schema.goals)
		.where(
			and(
				eq(schema.goals.shipId, ship.id),
				inArray(schema.goals.status, ['shipped', 'won', 'rejected'])
			)
		)
		.for('update');
	if (!goal) return 0;
	const bonus = goalBonus(goal, approvedHours, ship.claimedHours);
	const amount = goal.stake + bonus;
	await tx
		.insert(schema.ledger)
		.values({
			userId: goal.userId,
			amount,
			reason: 'goal_win',
			refType: 'goal',
			refId: goal.id,
			actorId
		})
		.onConflictDoUpdate({
			target: [schema.ledger.reason, schema.ledger.refType, schema.ledger.refId],
			set: { amount, actorId }
		});
	await tx
		.update(schema.goals)
		.set({ status: 'won', bonus, settledAt: now() })
		.where(eq(schema.goals.id, goal.id));
	return amount;
}

export async function loseGoal(tx: Tx, shipId: number) {
	const [goal] = await tx
		.update(schema.goals)
		.set({ status: 'rejected', settledAt: now() })
		.where(and(eq(schema.goals.shipId, shipId), eq(schema.goals.status, 'shipped')))
		.returning();
	if (goal) await tellLost(goal, "Your project wasn't accepted", tx);
}

// A rejected ship can be reopened for changes, and its goal comes back with it.
export async function reopenGoal(tx: Tx, shipId: number) {
	await tx
		.update(schema.goals)
		.set({ status: 'shipped', settledAt: null })
		.where(and(eq(schema.goals.shipId, shipId), eq(schema.goals.status, 'rejected')));
}

async function tellLost(goal: Goal, why: string, tx: Tx) {
	await notify(
		goal.userId,
		{
			kind: 'goal.missed',
			title: 'Goal missed',
			body: `${why}, so your ${goal.stake} staked acorns are gone. You can set a new goal any time.`,
			link: '/goals',
			dedupeKey: `goal.missed.${goal.id}`
		},
		tx
	);
}

export async function missGoals() {
	await db.transaction(async (tx) => {
		const late = await tx
			.update(schema.goals)
			.set({ status: 'missed', settledAt: now() })
			.where(
				and(
					eq(schema.goals.status, 'open'),
					lte(schema.goals.deadline, new Date(now().getTime() - GRACE_MS))
				)
			)
			.returning();
		for (const goal of late) await tellLost(goal, 'Time ran out', tx);

		// Asked for changes and never shipped again before the round closed.
		const stuck = await tx
			.select({ id: schema.goals.id })
			.from(schema.goals)
			.innerJoin(schema.ships, eq(schema.ships.id, schema.goals.shipId))
			.innerJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId))
			.where(
				and(
					eq(schema.goals.status, 'shipped'),
					eq(schema.ships.status, 'changes'),
					eq(schema.rounds.status, 'closed')
				)
			);
		if (!stuck.length) return;
		const closed = await tx
			.update(schema.goals)
			.set({ status: 'missed', settledAt: now() })
			.where(
				inArray(
					schema.goals.id,
					stuck.map((g) => g.id)
				)
			)
			.returning();
		for (const goal of closed)
			await tellLost(goal, 'The round closed before you shipped the changes', tx);
	});
}

export async function remindGoals() {
	const at = now();
	const rows = await db
		.select()
		.from(schema.goals)
		.where(
			and(
				eq(schema.goals.status, 'open'),
				gt(schema.goals.deadline, at),
				lte(schema.goals.deadline, new Date(at.getTime() + 24 * 36e5))
			)
		);
	for (const goal of rows) {
		if (goal.deadline.getTime() - goal.createdAt.getTime() <= 24 * 36e5) continue;
		await notify(goal.userId, {
			kind: 'goal.reminder',
			title: 'Less than a day left on your goal!',
			body: `Track ${goal.hours}h and ship before it ends to get your ${goal.stake} acorns back with a bonus.`,
			link: '/goals',
			dedupeKey: `goal.reminder.${goal.id}`
		});
	}
}
