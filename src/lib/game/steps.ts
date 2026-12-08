import type { Phase } from './phase.js';

export type StepInput = {
	phase: Phase | null;
	hackatime: boolean;
	github: boolean;
	ships: { status: string }[];
	targets: number;
	waiting: number;
};

export type Step = {
	key:
		| 'answer'
		| 'hackatime'
		| 'github'
		| 'ship'
		| 'changes'
		| 'review'
		| 'approved'
		| 'break'
		| 'globals'
		| 'no-targets'
		| 'counting'
		| 'none';
	title: string;
	help: string;
	action?: { label: string; href: string };
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function nextSteps(s: StepInput): Step[] {
	const steps: Step[] = [];
	const count = (status: string) => s.ships.filter((x) => x.status === status).length;
	const changes: Step = {
		key: 'changes',
		title:
			count('changes') === 1
				? 'Your project needs changes'
				: `${count('changes')} of your projects need changes`,
		help: 'A reviewer asked for a few changes. Make them and ship it again.',
		action: { label: 'See what to change', href: '/projects' }
	};

	if (s.waiting > 0)
		steps.push({
			key: 'answer',
			title: `Answer ${plural(s.waiting, 'fix', 'fixes')} on your project`,
			help: 'Accept or dispute each one within 24 hours :)',
			action: { label: 'Check fixes', href: '/break/defend' }
		});
	if (!s.hackatime)
		steps.push({
			key: 'hackatime',
			title: 'Connect Hackatime',
			help: 'You need Hackatime to track your coding hours.',
			action: { label: 'Connect', href: '/settings' }
		});
	if (!s.github)
		steps.push({
			key: 'github',
			title: 'Link GitHub',
			help: 'We use it to check your project repos and fix PRs.',
			action: { label: 'Link GitHub', href: '/settings' }
		});

	switch (s.phase) {
		case 'upcoming':
		case 'build':
			if (count('changes')) steps.push(changes);
			else if (count('pending'))
				steps.push({
					key: 'review',
					title:
						count('pending') === 1
							? 'Your project is waiting for review'
							: `${count('pending')} of your projects are waiting for review`,
					help: 'A reviewer will look at it soon. You can start another project or try a global target in the meantime.'
				});
			else if (count('approved'))
				steps.push({
					key: 'approved',
					title:
						count('approved') === 1
							? 'Your project is approved'
							: `${count('approved')} of your projects are approved`,
					help: 'You can keep shipping more projects, or try a global target while you wait for break week.'
				});
			else
				steps.push({
					key: 'ship',
					title: 'Build something and ship it',
					help: 'Make a project with at least 6 hours on Hackatime and ship it before the build round ends. Raccoons will try to break it in break week.',
					action: { label: 'Go to projects', href: '/projects' }
				});
			break;
		case 'break':
		case 'scoring':
			if (count('changes')) steps.push(changes);
			if (s.targets > 0)
				steps.push({
					key: 'break',
					title: `You have ${plural(s.targets, 'target', 'targets')}. Send a fix.`,
					help: 'Find a bug, open a fix PR, then deploy your fork and ship your fixes :)',
					action: { label: 'See targets', href: '/break' }
				});
			else if (s.phase === 'break')
				steps.push({
					key: 'globals',
					title: 'Try a global target',
					help: "You didn't ship a project this round, but global targets (Hack Club repos and public 300+ star repos) are open to everyone.",
					action: { label: 'Pick a target', href: '/break' }
				});
			else
				steps.push({
					key: 'no-targets',
					title: 'No targets this round',
					help: "You didn't ship a project this round, so you don't have any assigned targets."
				});
			break;
		case 'ready':
		case 'closed':
			steps.push({
				key: 'counting',
				title: 'Counting acorns',
				help: "The round is over. You'll get your bonus once all reviews are done."
			});
			break;
		default:
			steps.push({
				key: 'none',
				title: 'Nothing running yet',
				help: "The next season hasn't started yet. Check back soon."
			});
	}
	return steps;
}
