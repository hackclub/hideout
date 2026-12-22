import { gameState } from '#lib/server/game/season.js';
import { myProjects, shipHoursStart } from '#lib/server/game/ships.js';
import { dropGoal, goalProgress, myGoals, setGoal } from '#lib/server/game/goals.js';
import { attempt, num, str } from '#lib/server/actions.js';
import { rateLimit } from '#lib/server/ratelimit.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user!;
	const { season } = await gameState();
	const projects = (await myProjects(user.id)).map((r) => ({ ...r.project, shipped: !!r.ship }));
	const goals = [];
	for (const { goal, project } of await myGoals(user.id)) {
		const names = projects.find((p) => p.id === goal.projectId)?.hackatimeProjects ?? [];
		let tracked = goal.trackedHours;
		if (goal.status === 'open' && season && names.length) {
			const from = await shipHoursStart(user.id, null, names, season.startsAt);
			const progress = await goalProgress(user, goal.projectId, names, from).catch((e) => {
				console.error(e);
				return null;
			});
			tracked = progress?.tracked ?? null;
		}
		goals.push({
			id: goal.id,
			projectId: goal.projectId,
			project: project.name,
			hours: goal.hours,
			stake: goal.stake,
			multiplier: goal.multiplier,
			deadline: goal.deadline,
			status: goal.status,
			bonus: goal.bonus,
			tracked,
			linked: names.length > 0
		});
	}
	return {
		goals,
		projects: projects.filter((p) => !p.shipped).map((p) => ({ id: p.id, name: p.name }))
	};
};

export const actions: Actions = {
	set: async ({ request, locals }) => {
		const f = await request.formData();
		return attempt(async () => {
			rateLimit(locals.user!.id, 'goal', 30);
			await setGoal(locals.user!, num(f, 'project'), {
				hours: num(f, 'hours'),
				by: str(f, 'by'),
				stake: num(f, 'stake')
			});
		}, 'Goal set. Go build!');
	},
	drop: async ({ request, locals }) => {
		const f = await request.formData();
		return attempt(async () => {
			rateLimit(locals.user!.id, 'goal', 30);
			await dropGoal(locals.user!, num(f, 'id'));
		}, 'Goal dropped.');
	}
};
