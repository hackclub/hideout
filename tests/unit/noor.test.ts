import { describe, expect, it } from 'vitest';
import { noorBeat, noorReview, noorShip, type NoorEvent } from '../../src/lib/game/noor.js';

const input = {
	appUrl: 'https://hideout.example',
	ship: {
		repoUrl: 'https://github.com/example/mossy',
		demoUrl: 'https://mossy.example.com',
		runSteps: null,
		commitSha: 'a'.repeat(40),
		screenshots: ['/uploads/1.png', '/uploads/2.png'],
		hackatimeProjects: ['mossy'],
		kairosProjects: ['mossy-app'],
		claimedHours: 12.35,
		hoursFrom: new Date('2026-12-08T05:00:00Z'),
		createdAt: new Date('2026-12-20T10:00:00Z')
	},
	project: { name: 'Mossy', description: 'Waters plants.', updateDescription: null },
	round: { number: 2 },
	maker: {
		id: 7,
		name: 'Maren Kettle',
		firstName: 'Maren',
		lastName: 'Kettle',
		slackId: 'U01AB2CD3EF',
		githubLogin: 'example',
		verification: 'verified'
	},
	kairosUser: 'ident!1',
	quests: [{ id: 3, title: 'Make a game', description: '' }]
};

it('sends a heartbeat without anything Noor has no use for', () => {
	const beat = {
		time: 1766225000.5,
		project: 'mossy',
		entity: '/home/maren/mossy/src/plants.js',
		type: 'file',
		category: 'coding',
		editor: 'vscode',
		user_agent: 'vscode/1.96',
		lines: 120,
		lineno: 44,
		cursorpos: 9,
		is_write: null,
		ai_session: null,
		human_line_changes: null,
		machine: 'maren-laptop'
	};
	expect(noorBeat(beat)).toEqual({
		at: '2025-12-20T10:03:20.500Z',
		project: 'mossy',
		file: '/home/maren/mossy/src/plants.js',
		kind: 'coding',
		editor: 'vscode',
		agent: 'vscode/1.96',
		lines: 120,
		line: 44,
		column: 9,
		write: false,
		session: null,
		typed: null
	});
	expect(noorBeat({ ...beat, type: 'domain', entity: 'example.com' }).file).toBeNull();
});

describe('sending a ship to Noor', () => {
	it('sends whole seconds, full links and a short name', () => {
		const body = noorShip(input);
		expect(body.time).toEqual({
			claimed_seconds: 44460,
			window: { from: '2026-12-08T05:00:00.000Z', to: '2026-12-20T10:00:00.000Z' },
			sources: [
				{ source: 'kairos', tracker_user: 'ident!1', projects: ['mossy-app'] },
				{ source: 'hackatime', tracker_user: 'U01AB2CD3EF', projects: ['mossy'] }
			]
		});
		expect(body.screenshots[0]).toBe('https://hideout.example/uploads/1.png');
		expect(body.makers[0]).toMatchObject({
			external_id: '7',
			display_name: 'Maren K.',
			verified: true
		});
		expect(JSON.stringify(body)).not.toContain('Kettle');
		expect(body.fields).toMatchObject({ round: '2', quests: [{ key: '3', label: 'Make a game' }] });
	});

	it('leaves out what the ship does not have', () => {
		const body = noorShip({
			...input,
			ship: { ...input.ship, kairosProjects: [], hoursFrom: null },
			kairosUser: null,
			quests: []
		});
		expect(body.time.sources).toHaveLength(1);
		expect(body.time).not.toHaveProperty('window');
		expect(body.fields).not.toHaveProperty('quests');
	});
});

describe('reading a decision from Noor', () => {
	const review = (
		time: Partial<NonNullable<NoorEvent['review']>['time']>,
		over: Partial<NonNullable<NoorEvent['review']>> = {}
	): NonNullable<NoorEvent['review']> => ({
		id: 'rev_1',
		decision: 'approved',
		automatic: false,
		reviewer: { display_name: 'Sam R.', slack_id: 'U1' },
		time: { claimed_seconds: 44460, credited_seconds: 44460, ...time },
		outputs: {
			note: 'Nice.',
			features: 'Lists.',
			deflation: 'No time was cut.',
			extra: 'Beginner.'
		},
		fields: { tier: 2, 'quest.3': 'Reject', 'quest.4': 'Approve' },
		...over
	});

	it('gives back exactly the claimed hours when all of it was credited', () => {
		expect(noorReview(review({}))).toEqual({
			decision: 'approved',
			tier: 2,
			approvedHours: 12.35,
			note: 'Nice.',
			qi: { features: 'Lists.', deflation: '', notes: 'Beginner.' },
			quests: { 3: 'rejected', 4: 'approved' }
		});
	});

	it('round trips every claim to the cent', () => {
		for (let cents = 1; cents <= 20000; cents++) {
			const hours = cents / 100;
			const seconds = Math.round(hours * 3600);
			const time = {
				claimed_seconds: seconds,
				credited_seconds: seconds
			};
			expect(noorReview(review(time)).approvedHours).toBe(hours);
		}
	});

	it('says why the hours went down', () => {
		const outputs = { note: '', features: 'x', deflation: 'Quiet day.', extra: 'y' };
		const cut = review({ credited_seconds: 36000 }, { outputs });
		expect(noorReview(cut)).toMatchObject({
			approvedHours: 10,
			qi: { deflation: 'Quiet day.' }
		});
	});

	it('pays nothing for a ship that was sent back', () => {
		const back = noorReview(
			review(
				{ credited_seconds: 0 },
				{
					decision: 'changes',
					reviewer: null,
					automatic: true,
					outputs: { note: 'Fix the link.' },
					fields: {}
				}
			)
		);
		expect(back).toMatchObject({
			decision: 'changes',
			tier: null,
			approvedHours: null,
			note: 'Fix the link.'
		});
	});
});
