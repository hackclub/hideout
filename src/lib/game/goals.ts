import { etDay, parseEt } from './time.js';

export const GOAL_TIERS = [
	{ perDay: 5, minDays: 14, multiplier: 4 },
	{ perDay: 5, minDays: 7, multiplier: 3 },
	{ perDay: 5, minDays: 1, multiplier: 2 },
	{ perDay: 3, minDays: 1, multiplier: 1.5 },
	{ perDay: 2, minDays: 1, multiplier: 1.2 }
];
export const GOAL_MIN_HOURS = 4;
export const GOAL_MIN_STAKE = 5;
export const GOAL_MAX_STAKE = 100;
export const STAKE_PER_HOUR = 5;

const DAY = 864e5;

// Counts ET calendar days, today included, so "5h by tonight" is 5h a day.
export function goalDays(today: string, by: string) {
	return Math.round((Date.parse(by) - Date.parse(today)) / DAY) + 1;
}

export function goalDeadline(by: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(by)) return new Date(NaN);
	const next = Date.parse(by) + DAY;
	return Number.isNaN(next)
		? new Date(NaN)
		: parseEt(`${new Date(next).toISOString().slice(0, 10)}T00:00`);
}

// The last day a goal can end on, for a round whose build closes at this moment.
export function lastGoalDay(breakStartsAt: Date | string) {
	return etDay(new Date(new Date(breakStartsAt).getTime() - 1));
}

// The best payout for each pace on a goal this long, highest first.
export function goalTiers(days: number) {
	const open = GOAL_TIERS.filter((t) => days >= t.minDays);
	return open.filter((t, i) => open.findIndex((o) => o.perDay === t.perDay) === i);
}

export function goalMultiplier(hours: number, days: number) {
	if (!(hours > 0) || !(days >= 1)) return null;
	return goalTiers(days).find((t) => hours / days >= t.perDay)?.multiplier ?? null;
}

export function maxStake(hours: number) {
	return Math.min(GOAL_MAX_STAKE, Math.floor(hours) * STAKE_PER_HOUR);
}

// Review cuts shrink the bonus but never touch the stake.
export function goalBonus(
	goal: { stake: number; multiplier: number; hours: number },
	approved: number,
	claimed: number
) {
	const share = claimed > 0 ? Math.min(1, approved / claimed, approved / goal.hours) : 0;
	return Math.round(goal.stake * (goal.multiplier - 1) * share * 100) / 100;
}
