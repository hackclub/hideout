import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
	fixSubmission,
	shipSubmission,
	telescreenFields,
	telescreenLabel
} from '../../src/lib/game/telescreen.js';
import { verifyWebhook } from '../../src/lib/server/services/telescreen.js';

const user = { slackId: 'U01AB2CD3EF', hackatimeUserId: '4242' };

describe('telescreen submissions', () => {
	const ship = {
		id: 13,
		repoUrl: 'https://github.com/maya/mossy',
		demoUrl: 'https://maya.github.io/mossy',
		hackatimeProjects: ['mossy', 'mossy-api'],
		hoursFrom: new Date('2026-12-10T00:00:00Z'),
		createdAt: new Date('2026-12-21T10:48:46Z')
	};
	const buildStartsAt = new Date('2026-12-08T05:00:00Z');

	it('sends a ship with its own hour window', () => {
		expect(shipSubmission({ ship, name: 'Mossy', user, buildStartsAt })).toEqual({
			name: 'Mossy',
			kind: 'hackatime',
			codeUrl: 'https://github.com/maya/mossy',
			demoUrl: 'https://maya.github.io/mossy',
			submitter: { slackId: 'U01AB2CD3EF', hackatimeId: '4242' },
			hackatimeProjects: ['mossy', 'mossy-api'],
			window: { start: '2026-12-10T00:00:00.000Z', end: '2026-12-21T10:48:46.000Z' },
			externalId: 'ship-13'
		});
	});

	it('falls back to build start and leaves out a missing demo', () => {
		const body = shipSubmission({
			ship: { ...ship, hoursFrom: null, demoUrl: null },
			name: 'Mossy',
			user,
			buildStartsAt
		});
		expect(body?.window.start).toBe('2026-12-08T05:00:00.000Z');
		expect(body).not.toHaveProperty('demoUrl');
	});

	it('needs a Slack or numeric Hackatime id', () => {
		const none = { slackId: null, hackatimeUserId: null };
		expect(shipSubmission({ ship, name: 'Mossy', user: none, buildStartsAt })).toBeNull();
		const hackatimeOnly = shipSubmission({
			ship,
			name: 'Mossy',
			user: { slackId: null, hackatimeUserId: '77' },
			buildStartsAt
		});
		expect(hackatimeOnly?.submitter).toEqual({ hackatimeId: '77' });
		const badId = { slackId: null, hackatimeUserId: 'abc' };
		expect(shipSubmission({ ship, name: 'Mossy', user: badId, buildStartsAt })).toBeNull();
	});

	it('sends a fix claim from the fork', () => {
		expect(
			fixSubmission({
				assignmentId: 7,
				target: 'hackclub/sprig',
				forkUrl: 'https://github.com/maya/sprig',
				demoUrl: 'https://maya.github.io/sprig',
				hackatimeProject: 'sprig-fixes',
				user,
				from: new Date('2026-12-08T05:00:00Z'),
				until: new Date('2027-01-20T05:00:00Z')
			})
		).toMatchObject({
			name: 'hackclub/sprig fixes',
			codeUrl: 'https://github.com/maya/sprig',
			hackatimeProjects: ['sprig-fixes'],
			window: { start: '2026-12-08T05:00:00.000Z', end: '2027-01-20T05:00:00.000Z' },
			externalId: 'fix-7'
		});
	});
});

describe('telescreen results', () => {
	const base = {
		id: 'p1',
		externalId: 'ship-13',
		state: 'awaiting_review',
		creditedSeconds: null,
		review: null,
		outcome: null
	};

	it('keeps undecided projects empty', () => {
		expect(telescreenFields(base)).toEqual({
			state: 'awaiting_review',
			result: null,
			note: null,
			deductHours: null,
			creditedHours: null,
			outcome: null,
			reviewedAt: null
		});
		expect(telescreenLabel({ state: 'awaiting_review', result: null })).toBe('Waiting for review');
	});

	it('reads a pass with a deduction', () => {
		const fields = telescreenFields({
			...base,
			state: 'decided',
			creditedSeconds: 45120,
			review: {
				result: 'pass_with_deduction',
				note: ' Some time was idle. ',
				fields: { deflateHours: 1.5 },
				at: '2026-12-22T14:02:37.000Z'
			},
			outcome: { status: 'approved', reason: null, at: '2026-12-22T14:02:37.000Z' }
		});
		expect(fields).toMatchObject({
			result: 'pass_with_deduction',
			note: 'Some time was idle.',
			deductHours: 1.5,
			creditedHours: 12.53,
			outcome: 'approved'
		});
		expect(fields.reviewedAt?.toISOString()).toBe('2026-12-22T14:02:37.000Z');
		expect(telescreenLabel(fields)).toBe('Pass with a deduction');
	});

	it('falls back to the rejection reason and ignores a zero deduction', () => {
		const fields = telescreenFields({
			...base,
			state: 'decided',
			review: { result: 'fraud', note: null, fields: { deflateHours: 0 } },
			outcome: { status: 'rejected', reason: 'Copied project.' }
		});
		expect(fields.note).toBe('Copied project.');
		expect(fields.deductHours).toBeNull();
		expect(telescreenLabel(fields)).toBe('Fraud');
		expect(telescreenLabel({ state: 'withdrawn', result: null })).toBe('Withdrawn');
	});
});

describe('telescreen webhook signature', () => {
	const secret = 'whsec_test';
	const body = '{"event":"ping"}';
	const now = 1_800_000_000;
	const sign = (ts: number, b = body) =>
		`sha256=${createHmac('sha256', secret).update(`${ts}.${b}`).digest('hex')}`;

	it('accepts a fresh, correctly signed body', () => {
		expect(verifyWebhook(secret, String(now), sign(now), body, now)).toBe(true);
	});

	it('rejects a changed body, a wrong secret, an old timestamp and missing headers', () => {
		expect(verifyWebhook(secret, String(now), sign(now), '{"event":"x"}', now)).toBe(false);
		expect(verifyWebhook('whsec_other', String(now), sign(now), body, now)).toBe(false);
		expect(verifyWebhook(secret, String(now - 301), sign(now - 301), body, now)).toBe(false);
		expect(verifyWebhook(secret, null, sign(now), body, now)).toBe(false);
		expect(verifyWebhook('', String(now), sign(now), body, now)).toBe(false);
	});
});
