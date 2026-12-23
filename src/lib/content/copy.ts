export const site = {
	name: 'Hideout',
	tagline: 'Build your hideout. Keep Heidi out.',
	madeBy: 'Obay',
	sponsoredBy: 'Seba',
	slackChannel: '#hideout',
	slackUrl: 'https://hackclub.slack.com/archives/C0CFKL2CVMG'
};

export const faq: { q: string; a: string }[] = [
	{
		q: 'Who can join?',
		a: "Anyone 13 to 18, and it's free. You'll verify your age with Hack Club when you sign in."
	},
	{
		q: 'What can I build?',
		a: 'Any software: web apps, games, bots, CLIs, mobile apps, extensions, desktop apps. No hardware for this one :('
	},
	{
		q: 'How many hours do I need?',
		a: 'Ship as many projects as you want, as long as each has at least 4 hours on Hackatime. You also need to pick the project in Kairos (kairos.hackclub.com) to ship. Hours count from the start of the season (Nov 24).'
	},
	{
		q: 'How do I find bugs?',
		a: "Run the project and try to break it. You can look for security bugs too, just do it on your own copy and never on someone's live site. When you find something broken, fix it and open a pull request with steps to reproduce and a screenshot or log."
	},
	{
		q: 'What if I disagree with a fix?',
		a: 'You get 24 hours to accept or dispute it. No answer counts as accepted. If you dispute, a reviewer decides. Merging a real fix yourself halves what the bug costs you, while a dispute a reviewer overturns costs full.'
	},
	{
		q: 'What are quests?',
		a: 'Optional challenges you can pick when you ship (at most one per project). If a reviewer approves it, it unlocks a special shop item for you for good, like the Snacks grant or Phone grant. The item still costs acorns.'
	},
	{
		q: 'What are goals?',
		a: "Stake 5 to 100 acorns on tracking new hours and shipping a project by a day you pick. Hit it and, once approved, you get back up to 4x your stake based on your daily pace and how long your goal is, plus your normal acorns. Fewer approved hours shrink your bonus, but you keep your stake. If you miss it, drop it, or your project isn't accepted, the stake is gone."
	}
];

export const rules = {
	intro: 'Confused about something? Ask in #hideout on Slack.',
	sections: [
		{
			title: 'Seasons and rounds',
			items: [
				'Season 1 started Nov 24, and Round 1 is over.',
				'The rest of Season 1 is one build round from Dec 8 until the end of Mon Jan 11 (ET), then a final break week from Jan 12 to the end of Jan 19 (ET).',
				'In break week, approved projects become targets, and everyone who shipped gets projects to break.',
				'You can start a project any time and ship it during the build round. If a reviewer asks for changes, you can ship it again during break week too.'
			]
		},
		{
			title: 'Shipping',
			items: [
				'Ship as many projects as you want. Each needs at least 4 hours on Hackatime, and you also need to pick the project in Kairos (kairos.hackclub.com) to ship.',
				'Hours count from the start of the season (Nov 24).',
				'To ship, add a public GitHub repo, a working demo link, 2 screenshots, and a README that explains what it does and how to run it.',
				'Shipping freezes your project at that commit. You can only edit it again if a reviewer asks for changes.',
				"If you started the project before Nov 24 or shipped it to Hack Club before, tick the update box and say what's new."
			]
		},
		{
			title: 'Quests',
			items: [
				'You can pick at most one quest when you ship. A reviewer approves or rejects it along with your project.',
				'An approved quest unlocks its shop item for you for good, though the item still costs acorns.',
				'Early bird: ship your project by the end of Dec 31 ET. Unlocks Coffee & energy drinks to stay focused early!',
				'Build with a friend: both of you ship the same project from your own accounts with your own hours, pick this quest, Unlocks the Snacks grant.',
				'Phone app: build an Android or iOS app people can install, as an APK or on an app store. Unlocks the Phone grant',
				"Make a game: build a game people can play, Then you can buy other people's games or art assets to continue working on your game!",
				'Study app: build an app or site that helps people learn or study something. Unlocks the Exam fee grant'
			]
		},
		{
			title: 'Tiers',
			items: [
				'Tier 1: A static page or simple script.',
				'Tier 2: Real features, stored data, and app logic.',
				'Tier 3: Logins, a backend, multiplayer, or real attack surface.',
				'Higher tiers start with more points.'
			]
		},
		{
			title: 'Breaking in',
			items: [
				"During break week, you get 3 other people's projects to break into.",
				"A bug is anything reproducible that crashes, leaks data, or doesn't work the way it's supposed to.",
				'Fix it in a fork, open a PR on their repo, and submit the link here. You can send up to 3 fixes per target.',
				'To get your break hours, send at least one fix PR, then deploy your fork with your fixes and ship it here (one per target).',
				'Duplicate and "not a bug" PRs still count for hours, just no points.',
				"Only new PRs opened during break week count, and PRs that only change docs (like the README) don't count.",
				'Track each target in its own folder on Hackatime so your hours stay separate.'
			]
		},
		{
			title: 'Global targets',
			items: [
				"Global targets are open during build and break week, even if you didn't ship a project this round.",
				"Any repo in the Hack Club GitHub org that isn't archived, or any public repo with 300+ stars, is fair game (just not your own).",
				'Open your fix PR on the project or on your own fork, then deploy your fork and ship your fixes here.',
				'You can send up to 3 fixes per target. Global fixes earn 0.8x points, up to 100 points per person in a round.'
			]
		},
		{
			title: 'Severity',
			items: [
				'Minor: Broken mobile layout, dead links, or a typo in a key flow.',
				"Major: Something that doesn't work as intended, like a crash or data not saving.",
				'Critical: Security holes (leaked data, XSS, broken auth) or data loss.'
			]
		},
		{
			title: 'Answering fixes',
			items: [
				"Builders have 24 hours to accept or dispute a fix. If they don't reply, it counts as accepted.",
				'If a fix is disputed, a reviewer decides within 24 hours.'
			]
		},
		{
			title: 'Acorns',
			items: [
				'1 acorn is worth $0.25 in the shop.',
				'Every approved hour of building or breaking earns 15 acorns right away.',
				'Every approved hour also adds 5 acorns to the bonus pool, which gets split by points when the round ends.',
				'Your share of the pool caps at 2x what your hours earned that round. (Round 1 kept its old rates, and leftover pool acorns roll into Round 2.)',
				'Invite a friend and when they ship their first project, you get 10 acorns and they get 5.'
			]
		},
		{
			title: 'Points',
			items: [
				'Merged fixes earn 5 (minor), 15 (major), or 40 (critical) points.',
				'Accepted fixes on global targets earn 4 (minor), 12 (major), or 32 (critical) points, up to 100 points in a round.',
				'Your shipped project starts with 0 (Tier 1), 20 (Tier 2), or 40 (Tier 3) points.',
				'Bugs found in your project take off 2, 6, or 16 points depending on severity. Merge the fix yourself and you only lose half :)',
				'Unbreakable bonus: if nobody finds a bug and a reviewer agrees your project held up well, its points get multiplied by 1.5x.'
			]
		},
		{
			title: 'Fair play',
			items: [
				"Only break into projects you're assigned and global targets, and only by sending fixes. Don't attack or spam anyone's live site.",
				'AI-assisted projects are fine as long as you track them with Kairos (kairos.hackclub.com) and put real work into them.',
				"Don't sneak anything malicious into a PR.",
				'Planting bugs for friends, using alt accounts, or faking hours will get you banned.'
			]
		}
	]
};
