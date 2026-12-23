import { error, redirect } from '@sveltejs/kit';
import { gameState, roundById } from '#lib/server/game/season.js';
import {
	deleteProject,
	isLocked,
	projectFor,
	saveProject,
	shipHoursStart,
	shipProject,
	shipsIn,
	type ProjectInput
} from '#lib/server/game/ships.js';
import { openGoalFor } from '#lib/server/game/goals.js';
import { activeQuests, shipQuests } from '#lib/server/game/quests.js';
import * as hackatime from '#lib/server/services/hackatime.js';
import * as kairos from '#lib/server/services/kairos.js';
import { incomingFixes } from '#lib/server/views.js';
import { attempt, str } from '#lib/server/actions.js';
import { rateLimit } from '#lib/server/ratelimit.js';
import { now } from '#lib/server/clock.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const user = locals.user!;
	const row = await projectFor(user.id, Number(params.id));
	if (!row) error(404, 'Project not found');
	const again = row.ship?.status === 'changes';
	const state = again ? await roundById(row.ship!.roundId) : await gameState();
	const round = state?.round ?? null;
	const building = again
		? Boolean(round && ['build', 'break', 'scoring'].includes(round.phase))
		: round?.phase === 'build';
	const others = round
		? (await shipsIn(user.id, [round.id])).filter(
				(s) => s.status !== 'rejected' && s.projectId !== row.project.id
			)
		: [];
	const from =
		building && state?.season
			? await shipHoursStart(
					user.id,
					row.ship?.id ?? null,
					row.project.hackatimeProjects,
					state.season.startsAt
				)
			: undefined;
	const ht =
		!isLocked(row.ship) && hackatime.isConnected(user)
			? await hackatime.projectsOrDown(user, from, building ? now() : undefined)
			: { projects: [], down: false };
	const htProjects = ht.projects.sort((a, b) => b.seconds - a.seconds);
	for (const name of row.project.hackatimeProjects)
		if (!htProjects.some((p) => p.name === name)) htProjects.push({ name, seconds: 0 });
	const ks = !isLocked(row.ship)
		? await kairos.projectsOrDown(user, from, building ? now() : undefined)
		: { state: 'off' as const, projects: [] as kairos.KairosProject[] };
	const kairosProjects = ks.projects.sort((a, b) => b.seconds - a.seconds);
	if (ks.state !== 'off')
		for (const name of row.project.kairosProjects)
			if (!kairosProjects.some((p) => p.name === name)) kairosProjects.push({ name, seconds: 0 });
	return {
		project: row.project,
		goal: await openGoalFor(row.project.id),
		ship: row.ship,
		shipRound: row.round,
		fixes: row.ship ? await incomingFixes([row.ship.id]) : [],
		htProjects,
		htDown: ht.down,
		kairosProjects,
		kairos: ks.state,
		building,
		hoursFrom: from,
		quests: await activeQuests(user.id, row.ship?.id ?? null),
		picks: row.ship ? await shipQuests(row.ship.id) : [],
		closesAt: building ? (again ? round!.scoringEndsAt : round!.breakStartsAt) : undefined,
		taken: others.flatMap((s) => s.hackatimeProjects)
	};
};

function projectInput(f: FormData): ProjectInput {
	return {
		name: str(f, 'name'),
		description: str(f, 'description'),
		repoUrl: str(f, 'repoUrl'),
		demoUrl: str(f, 'demoUrl'),
		hackatimeProjects: f.getAll('hackatime').map(String),
		kairosProjects: f.getAll('kairos').map(String),
		quests: f
			.getAll('quest')
			.map(Number)
			.filter((n) => Number.isInteger(n) && n > 0),
		isUpdate: f.get('isUpdate') === 'on',
		updateDescription: str(f, 'updateDescription'),
		screenshots: ['screenshot1', 'screenshot2'].map((key) => {
			const file = f.get(key);
			return file instanceof File && file.size > 0 ? file : null;
		})
	};
}

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const f = await request.formData();
		return attempt(async () => {
			rateLimit(locals.user!.id, 'save', 30);
			await saveProject(locals.user!, Number(params.id), projectInput(f));
		}, 'Saved!');
	},
	ship: async ({ request, locals, params }) => {
		const f = await request.formData();
		return attempt(async () => {
			rateLimit(locals.user!.id, 'ship');
			await shipProject(locals.user!, Number(params.id), projectInput(f));
		}, 'Shipped! Your project is frozen at this commit, and a reviewer will look at it soon.');
	},
	delete: async ({ locals, params }) =>
		attempt(async () => {
			await deleteProject(locals.user!, Number(params.id));
			redirect(303, '/projects');
		})
};
