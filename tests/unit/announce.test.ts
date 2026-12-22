import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../src/lib/server/config.js';
import { announceGoal, announceShip } from '../../src/lib/server/announce.js';

type Body = { channel: string; text: string; blocks?: { type: string; image_url?: string }[] };
let sent: Body[] = [];
let replies: object[] = [];

const goal = {
	hours: 70,
	stake: 100,
	deadline: new Date('2027-01-05T05:00:00Z')
};
const project = {
	name: 'Moss',
	description: 'A tiny\nmoss sim',
	demoUrl: 'https://moss.test',
	screenshots: ['/uploads/a.png']
};
const ship = { repoUrl: 'https://github.com/a/moss', claimedHours: 5.83 };
const settle = () => new Promise((r) => setTimeout(r));

beforeEach(() => {
	sent = [];
	replies = [];
	config.slack.announceChannel = 'C1';
	config.appUrl = 'https://hideout.test';
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
		sent.push(JSON.parse(init.body as string));
		return new Response(JSON.stringify(replies.shift() ?? { ok: true }));
	});
});

afterEach(() => {
	config.slack.announceChannel = '';
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('announce', () => {
	it('posts a goal with its hours and last day', async () => {
		announceGoal({ slackId: 'U1' }, 'Moss', goal);
		await settle();
		expect(sent).toHaveLength(1);
		expect(sent[0].channel).toBe('C1');
		expect(sent[0].text).toContain('<@U1>');
		expect(sent[0].text).toContain('Mon, Jan 4');
		expect(sent[0].text).toContain('70+ hours');
	});

	it('posts a ship with its screenshot and links', async () => {
		announceShip({ slackId: 'U1' }, project, ship);
		await settle();
		expect(sent).toHaveLength(1);
		expect(sent[0].text).toContain('5.8 hours');
		expect(sent[0].text).toContain('> A tiny moss sim');
		expect(sent[0].blocks![1].image_url).toBe('https://hideout.test/uploads/a.png');
	});

	it('sends it without the picture when Slack refuses the blocks', async () => {
		replies = [{ ok: false, error: 'invalid_blocks' }];
		announceShip({ slackId: 'U1' }, project, ship);
		await settle();
		expect(sent).toHaveLength(2);
		expect(sent[1].blocks).toBeUndefined();
	});

	it("can't be used to ping the channel", async () => {
		announceShip(
			{ slackId: 'U1' },
			{
				...project,
				name: '<!channel>',
				description: '<!here>',
				demoUrl: 'https://a.test/>|<!here>'
			},
			ship
		);
		announceGoal({ slackId: 'U1' }, '<!channel>', goal);
		await settle();
		for (const s of sent) expect(s.text).not.toContain('<!');
	});

	it('stays quiet without a channel or a Slack ID', async () => {
		announceGoal({ slackId: null }, 'Moss', goal);
		config.slack.announceChannel = '';
		announceGoal({ slackId: 'U1' }, 'Moss', goal);
		announceShip({ slackId: 'U1' }, project, ship);
		await settle();
		expect(sent).toHaveLength(0);
	});
});
