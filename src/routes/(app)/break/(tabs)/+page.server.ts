import { redirect } from '@sveltejs/kit';
import { gameState } from '#lib/server/game/season.js';
import { shipsIn } from '#lib/server/game/ships.js';
import { pickGlobal } from '#lib/server/game/globals.js';
import { targetCards } from '#lib/server/views.js';
import { attempt, str } from '#lib/server/actions.js';
import { rateLimit } from '#lib/server/ratelimit.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user!;
	const { raid, round, config, raidConfig } = await gameState();
	const rules = {
		responseHours: config.responseHours,
		maxPairPrsPerRound: raidConfig.maxPairPrsPerRound,
		globalMinStars: config.globalMinStars,
		globalPointsCap: config.globalPointsCap
	};
	if (!raid || !round)
		return {
			targets: [],
			shipped: false,
			config: rules,
			raidRound: null,
			globalsOpen: false,
			peersOpenAt: null
		};
	const targets = await targetCards(user.id, raid.id);
	if (round.id !== raid.id)
		targets.push(...(await targetCards(user.id, round.id)).filter((t) => t.global));
	return {
		targets,
		raidRound: { phase: raid.phase, scoringEndsAt: raid.scoringEndsAt },
		globalsOpen: ['build', 'break'].includes(round.phase),
		peersOpenAt: ['upcoming', 'build'].includes(round.phase) ? round.breakStartsAt : null,
		shipped: (await shipsIn(user.id, [round.id])).length > 0,
		config: rules
	};
};

export const actions: Actions = {
	pick: async ({ request, locals }) => {
		const f = await request.formData();
		return attempt(async () => {
			rateLimit(locals.user!.id, 'pickGlobal');
			const id = await pickGlobal(locals.user!, str(f, 'repoUrl'));
			redirect(303, `/break/targets/${id}`);
		});
	}
};
