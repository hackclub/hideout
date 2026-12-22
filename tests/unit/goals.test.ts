import { describe, expect, it } from 'vitest';
import {
	goalBonus,
	goalDays,
	goalDeadline,
	goalMultiplier,
	goalTiers,
	lastGoalDay,
	maxStake
} from '../../src/lib/game/goals.js';

describe('goals', () => {
	it('pays by the pace, with nothing under 2h a day', () => {
		expect(goalMultiplier(4, 3)).toBeNull();
		expect(goalMultiplier(4, 2)).toBe(1.2);
		expect(goalMultiplier(14, 5)).toBe(1.2);
		expect(goalMultiplier(15, 5)).toBe(1.5);
		expect(goalMultiplier(24, 5)).toBe(1.5);
		expect(goalMultiplier(25, 5)).toBe(2);
		expect(goalMultiplier(NaN, 2)).toBeNull();
		expect(goalMultiplier(4, 0)).toBeNull();
	});

	it('pays 3x and 4x for keeping 5h a day up for one and two weeks', () => {
		expect(goalMultiplier(60, 6)).toBe(2);
		expect(goalMultiplier(35, 7)).toBe(3);
		expect(goalMultiplier(34, 7)).toBe(1.5);
		expect(goalMultiplier(65, 13)).toBe(3);
		expect(goalMultiplier(70, 14)).toBe(4);
		expect(goalMultiplier(69, 14)).toBe(1.5);
		expect(goalMultiplier(28, 14)).toBe(1.2);
	});

	it('offers one payout per pace', () => {
		const at = (days: number) => goalTiers(days).map((t) => t.multiplier);
		expect(at(6)).toEqual([2, 1.5, 1.2]);
		expect(at(7)).toEqual([3, 1.5, 1.2]);
		expect(at(14)).toEqual([4, 1.5, 1.2]);
	});

	it('counts today as a day', () => {
		expect(goalDays('2026-12-22', '2026-12-22')).toBe(1);
		expect(goalDays('2026-12-22', '2027-01-11')).toBe(21);
	});

	it('ends at midnight ET after the picked day', () => {
		expect(goalDeadline('2027-01-11').toISOString()).toBe('2027-01-12T05:00:00.000Z');
		expect(goalDeadline('2027-03-13').toISOString()).toBe('2027-03-14T05:00:00.000Z');
		expect(goalDeadline('2027-03-14').toISOString()).toBe('2027-03-15T04:00:00.000Z');
		expect(Number.isNaN(goalDeadline('nope').getTime())).toBe(true);
		expect(Number.isNaN(goalDeadline('2027-13-40').getTime())).toBe(true);
	});

	it('lets the last goal end with the build round', () => {
		expect(lastGoalDay('2027-01-12T05:00:00Z')).toBe('2027-01-11');
	});

	it('caps the stake at 5 per hour and 100 total', () => {
		expect(maxStake(4)).toBe(20);
		expect(maxStake(20)).toBe(100);
		expect(maxStake(60)).toBe(100);
	});

	it('shrinks the bonus with the review cut', () => {
		const goal = { stake: 100, multiplier: 2, hours: 20 };
		expect(goalBonus(goal, 20, 20)).toBe(100);
		expect(goalBonus(goal, 10, 20)).toBe(50);
		expect(goalBonus(goal, 0, 20)).toBe(0);
		expect(goalBonus({ ...goal, multiplier: 1.2 }, 20, 20)).toBe(20);
	});

	it('shrinks it too when a reship drops below the goal', () => {
		expect(goalBonus({ stake: 100, multiplier: 2, hours: 20 }, 10, 10)).toBe(50);
	});

	it('leaves a big ship alone when only older hours were on top', () => {
		expect(goalBonus({ stake: 100, multiplier: 2, hours: 20 }, 40, 40)).toBe(100);
	});
});
