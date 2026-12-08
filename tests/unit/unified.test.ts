import { describe, expect, it } from 'vitest';
import {
	unifiedFields,
	unifiedFixFields,
	unifiedFixWarnings,
	unifiedWarnings,
	type UnifiedFixInput,
	type UnifiedInput
} from '../../src/lib/game/unified.js';

const qi = {
	features: 'Markdown editor, offline sync.',
	deflation: '',
	notes: 'Beginner, 16 commits.'
};

const input = (over: Partial<UnifiedInput> = {}): UnifiedInput => ({
	appUrl: 'https://hideout.hackclub.com',
	ship: {
		id: 42,
		repoUrl: 'https://github.com/mayabuilds/mossy-notes',
		demoUrl: 'https://mayabuilds.github.io/mossy-notes',
		commitSha: 'abc1234',
		screenshots: ['/uploads/shot.png', 'https://cdn.example.com/b.webp'],
		hackatimeProjects: ['mossy-notes', 'mossy-api'],
		claimedHours: 12.5,
		approvedHours: 12.5,
		reviewNote: 'Nice work.',
		kairosProjects: ['mossy'],
		reviewedAt: new Date('2026-11-10T12:00:00Z'),
		createdAt: new Date('2026-11-08T18:00:00Z')
	},
	qi,
	user: {
		name: 'Maya Lin',
		firstName: null,
		lastName: null,
		email: 'maya@example.com',
		birthday: '2010-04-02',
		githubLogin: 'mayabuilds',
		hackatimeUserId: 'ht-maya',
		address: {
			line1: '12 Oak Lane',
			city: 'Portland',
			state: 'OR',
			postcode: '97201',
			country: 'US'
		}
	},
	project: { description: 'A notes app for the woods.', updateDescription: null },
	season: { name: 'Season 1' },
	round: { number: 2, buildStartsAt: new Date('2026-11-02T00:00:00-05:00') },
	reviewer: { name: 'Seba' },
	...over
});

const J = {
	projects: 'Justification - Hackatime Project Name(s) + Date Range(s)',
	id: 'Justification - Submitter Hackatime ID',
	features: 'Justification - Specific Technical Features',
	deflation: 'Justification - Deflation Justification',
	more: 'Justification - Additional Justification'
};

describe('unified fields', () => {
	it('maps a ship to the submission fields', () => {
		const f = unifiedFields(input());
		expect(f).toMatchObject({
			hideout_ship_id: '42',
			'First Name': 'Maya',
			'Last Name': 'Lin',
			Email: 'maya@example.com',
			Birthday: '2010-04-02',
			'Code URL': 'https://github.com/mayabuilds/mossy-notes',
			'Playable URL': 'https://mayabuilds.github.io/mossy-notes',
			'GitHub Username': 'mayabuilds',
			'Optional - Override Hours Spent': 12.5,
			City: 'Portland'
		});
	});

	it('sends both screenshots, making local ones absolute', () => {
		expect(unifiedFields(input()).Screenshot).toEqual([
			{ url: 'https://hideout.hackclub.com/uploads/shot.png' },
			{ url: 'https://cdn.example.com/b.webp' }
		]);
		const none = input();
		none.ship = { ...none.ship, screenshots: [] };
		expect(unifiedFields(none).Screenshot).toBeUndefined();
	});

	it('fills the separate justification columns and leaves the override empty', () => {
		const f = unifiedFields(input());
		expect(f['Optional - Override Hours Spent Justification']).toBeUndefined();
		expect(f[J.projects]).toBe('mossy-notes 11/2/2026-11/8/2026, mossy-api 11/2/2026-11/8/2026');
		expect(f[J.id]).toBe('ht-maya');
		expect(f[J.features]).toBe('Markdown editor, offline sync.');
		expect(f[J.deflation]).toBeUndefined();
		const more = f[J.more] as string;
		expect(more.startsWith('Beginner, 16 commits.\n\n')).toBe(true);
		expect(more).toContain('Claimed 12.5h on Hackatime, approved 12.5h.');
		expect(more).toContain('Kairos projects: mossy');
		expect(more).toContain(
			'Reviewed by Seba on 2026-11-10: https://hideout.hackclub.com/review/ships/42'
		);
		expect(more).toContain('https://github.com/mayabuilds/mossy-notes/tree/abc1234');
		expect(more).toContain('https://github.com/mayabuilds/mossy-notes/commits/abc1234');
	});

	it('keeps the note to the maker out once there is a QI justification', () => {
		const f = unifiedFields(input());
		expect(JSON.stringify(f)).not.toContain('Nice work.');
	});

	it('puts the numbers in front of the deflation reason, only when deflated', () => {
		const cut = input({ qi: { ...qi, deflation: 'An hour of it had no edits.' } });
		cut.ship = { ...cut.ship, approvedHours: 10 };
		expect(unifiedFields(cut)[J.deflation]).toBe(
			'Deflated from 12.5 hours to 10 hours. An hour of it had no edits.'
		);
		expect(unifiedWarnings(cut)).not.toContain('Deflated with no reason.');
		const bare = input();
		bare.ship = { ...bare.ship, approvedHours: 10 };
		expect(unifiedWarnings(bare)).toContain('Deflated with no reason.');
	});

	it('falls back to the note for ships approved before the QI box', () => {
		const old = input({ qi: null });
		const f = unifiedFields(old);
		expect((f[J.more] as string).startsWith('Nice work.\n\n')).toBe(true);
		expect(f[J.features]).toBeUndefined();
		expect(unifiedWarnings(old)).toEqual([
			'Approved before the QI box, so the note to the maker stands in for the justification.',
			'No technical features.'
		]);
	});

	it('sends what is new for updates to older projects', () => {
		expect(unifiedFields(input())['Optional - Override Duplicate Justification']).toBeUndefined();
		const update = input({
			project: { description: 'A notes app.', updateDescription: 'Added sync and dark mode.' }
		});
		const dup = unifiedFields(update)['Optional - Override Duplicate Justification'] as string;
		expect(dup).toContain("What's new: Added sync and dark mode.");
		expect(dup).toContain('The hours only count time since 11/2/2026');
	});

	it('uses the ship hours window start for the Hackatime range', () => {
		const base = input();
		const f = unifiedFields(
			input({ ship: { ...base.ship, hoursFrom: new Date('2026-11-05T12:00:00Z') } })
		);
		expect(f[J.projects]).toBe('mossy-notes 11/5/2026-11/8/2026, mossy-api 11/5/2026-11/8/2026');
	});

	it('explains an 18 year old who might be 19 by review time', () => {
		expect(unifiedFields(input())['Optional - Override Age Justification']).toBeUndefined();
		const old = input();
		old.user = { ...old.user, birthday: '2007-12-01' };
		expect(unifiedFields(old)['Optional - Override Age Justification']).toBe(
			"They were 18 when they shipped on 11/8/2026, so it counts even if they're 19 when this is reviewed (they turn 19 on 12/1/2026)."
		);
		const over = input();
		over.user = { ...over.user, birthday: '2007-11-01' };
		expect(unifiedWarnings(over)).toContain('They were over 18 when they did this.');
	});

	it('flags what Airtable or QI would bounce', () => {
		expect(unifiedWarnings(input())).toEqual([]);
		const rough = input();
		rough.ship = { ...rough.ship, demoUrl: null, screenshots: [] };
		rough.user = { ...rough.user, name: 'maya', address: null, birthday: null };
		expect(unifiedWarnings(rough)).toEqual([
			'No last name.',
			'No birthday.',
			'Address is missing or incomplete.',
			'No demo, so the Playable URL is just the repo.',
			'No screenshot.'
		]);
	});

	it('prefers HCA names and falls back to splitting the display name', () => {
		const hca = input();
		hca.user = { ...hca.user, name: 'maya', firstName: 'Maya', lastName: 'Lin-Park' };
		expect(unifiedFields(hca)).toMatchObject({ 'First Name': 'Maya', 'Last Name': 'Lin-Park' });
		const split = input();
		split.user = { ...split.user, name: 'Maya Rose Lin' };
		expect(unifiedFields(split)).toMatchObject({ 'First Name': 'Maya', 'Last Name': 'Rose Lin' });
	});
});

const fixInput = (over: Partial<UnifiedFixInput> = {}): UnifiedFixInput => ({
	appUrl: 'https://hideout.hackclub.com',
	fix: {
		assignmentId: 7,
		forkUrl: 'https://github.com/mayabuilds/pocket-forge',
		demoUrl: 'https://mayabuilds.github.io/pocket-forge',
		screenshotUrl: '/uploads/fix.png',
		hackatimeProject: 'pocket-forge-fork',
		note: 'Fixed the crash when loading an empty save and escaped item names in the shop.',
		hoursFrom: new Date('2026-11-16T00:00:00-05:00'),
		claimedHours: 4,
		approvedHours: 4,
		reviewNote: null,
		reviewedAt: new Date('2026-11-20T09:00:00Z')
	},
	qi: {
		features: 'First time in this codebase, traced the save loader to find the crash.',
		deflation: '',
		notes: 'Tested the demo, both fixes are in.'
	},
	target: {
		shipId: 9,
		name: 'Pocket Forge',
		repoUrl: 'https://github.com/noahdev/pocket-forge',
		commitSha: 'def5678'
	},
	prs: [
		{
			url: 'https://github.com/noahdev/pocket-forge/pull/3',
			title: 'Fix crash on empty save',
			status: 'merged'
		},
		{
			url: 'https://github.com/noahdev/pocket-forge/pull/5',
			title: 'Escape item names',
			status: 'accepted'
		}
	],
	user: input().user,
	season: { name: 'Season 1' },
	round: {
		number: 2,
		breakStartsAt: new Date('2026-11-16T00:00:00-05:00'),
		breakEndsAt: new Date('2026-11-23T00:00:00-05:00')
	},
	reviewer: { name: 'Seba' },
	...over
});

const more = (i: UnifiedFixInput) => unifiedFixFields(i)[J.more] as string;

describe('unified fields for shipped fixes', () => {
	it('maps fixes to their own row with the fork, its demo and the raccoon', () => {
		const f = unifiedFixFields(fixInput());
		expect(f).toMatchObject({
			hideout_ship_id: 'fix-7',
			'First Name': 'Maya',
			'Last Name': 'Lin',
			Email: 'maya@example.com',
			Birthday: '2010-04-02',
			City: 'Portland',
			'GitHub Username': 'mayabuilds',
			'Code URL': 'https://github.com/mayabuilds/pocket-forge',
			'Playable URL': 'https://mayabuilds.github.io/pocket-forge',
			Screenshot: [{ url: 'https://hideout.hackclub.com/uploads/fix.png' }],
			'Optional - Override Hours Spent': 4
		});
		expect(f['Optional - Override Hours Spent Justification']).toBeUndefined();
	});

	it('never shares an id with a build ship', () => {
		const shipId = unifiedFields(input({ ship: { ...input().ship, id: 7 } })).hideout_ship_id;
		expect(unifiedFixFields(fixInput()).hideout_ship_id).not.toBe(shipId);
	});

	it('uses what the raccoon said they worked on as the description', () => {
		expect(unifiedFixFields(fixInput()).Description).toBe(
			'Fixed the crash when loading an empty save and escaped item names in the shop.'
		);
	});

	it('warns when the technical features are missing', () => {
		const bare = fixInput({ qi: { features: '', deflation: '', notes: 'ok' } });
		expect(unifiedFixFields(bare)[J.features]).toBeUndefined();
		expect(unifiedFixWarnings(bare)).toEqual(['No technical features.']);
	});

	it('describes a global target without a ship page or frozen commit', () => {
		const text = more(
			fixInput({
				target: {
					shipId: null,
					name: 'Hideout',
					repoUrl: 'https://github.com/hackclub/hideout',
					commitSha: null
				}
			})
		);
		expect(text).toContain(
			'Target: Hideout, an open source project at https://github.com/hackclub/hideout'
		);
		expect(text).not.toContain('/review/ships/');
		expect(text).not.toContain('frozen at');
	});

	it('justifies the hours like a build ship', () => {
		const f = unifiedFixFields(fixInput());
		expect(f[J.projects]).toBe('pocket-forge-fork 11/16/2026-11/23/2026');
		expect(f[J.id]).toBe('ht-maya');
		expect(f[J.features]).toBe(
			'First time in this codebase, traced the save loader to find the crash.'
		);
		expect(f[J.deflation]).toBeUndefined();
		const text = more(fixInput());
		expect(text.startsWith('Tested the demo, both fixes are in.\n\n')).toBe(true);
		expect(text).toContain('Claimed 4h on Hackatime, approved 4h.');
		expect(text).toContain('Reviewed by Seba on 2026-11-20.');
		expect(text).toContain('https://hideout.hackclub.com/review/ships/9');
		expect(text).toContain('https://github.com/noahdev/pocket-forge/tree/def5678');
		expect(text).toContain('Fork with the fixes: https://github.com/mayabuilds/pocket-forge');
		expect(text).toContain('- https://github.com/noahdev/pocket-forge/pull/3 (merged)');
		expect(unifiedFixWarnings(fixInput())).toEqual([]);
	});

	it('starts the hours range where the fix hours were counted from', () => {
		const base = fixInput();
		const f = unifiedFixFields({
			...base,
			fix: { ...base.fix, hoursFrom: new Date('2026-11-09T00:00:00-05:00') }
		});
		expect(f[J.projects]).toBe('pocket-forge-fork 11/9/2026-11/23/2026');
	});

	it('fills the deflation column when hours were cut', () => {
		const cut = fixInput({
			qi: { features: 'x', deflation: 'Half of it was setting up the deploy.', notes: 'ok' }
		});
		cut.fix = { ...cut.fix, approvedHours: 2.5 };
		const f = unifiedFixFields(cut);
		expect(f[J.deflation]).toBe(
			'Deflated from 4 hours to 2.5 hours. Half of it was setting up the deploy.'
		);
		expect(f['Optional - Override Hours Spent']).toBe(2.5);
	});
});
