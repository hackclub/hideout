import { error } from '@sveltejs/kit';
import { gameState, roundConfig, type RoundView } from '#lib/server/game/season.js';
import { submitFix, withdrawFix, type Severity } from '#lib/server/game/bugs.js';
import { shipFixes } from '#lib/server/game/hours.js';
import * as hackatime from '#lib/server/services/hackatime.js';
import * as kairos from '#lib/server/services/kairos.js';
import { myTargets } from '#lib/server/views.js';
import { attempt, num, str } from '#lib/server/actions.js';
import { rateLimit } from '#lib/server/ratelimit.js';
import { now } from '#lib/server/clock.js';
import { globalPoints } from '#lib/game/score.js';
import { fixWindowStart } from '#lib/game/phase.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const user = locals.user!;
	const { season, raid, round } = await gameState();
	let found: { t: Awaited<ReturnType<typeof myTargets>>[number]; r: RoundView } | null = null;
	for (const r of new Set([raid, round])) {
		const t = r && (await myTargets(user.id, r.id)).find((t) => t.a.id === Number(params.id));
		if (t) {
			found = { t, r: r! };
			break;
		}
	}
	if (!found) error(404, 'Not found');
	const { t, r: target } = found;
	const config = roundConfig(season, target);
	const open = t.target.global ? ['build', 'break', 'scoring'] : ['break', 'scoring'];
	const live = open.includes(target.phase);
	const since = fixWindowStart(target, t.target.global, t.a.createdAt);
	const ht =
		hackatime.isConnected(user) && live
			? await hackatime.projectsOrDown(user, since, now())
			: { projects: [], down: false };
	const ks = live
		? await kairos.projectsOrDown(user, since, now())
		: { state: 'off' as const, projects: [] as kairos.KairosProject[] };
	const kairosProjects = ks.projects.sort((a, b) => b.seconds - a.seconds);
	const saved = t.a.kairosProject;
	if (saved && ks.state !== 'off' && !kairosProjects.some((p) => p.name === saved))
		kairosProjects.push({ name: saved, seconds: 0 });
	return {
		t,
		phase: target.phase,
		htProjects: ht.projects,
		htDown: ht.down,
		kairosProjects,
		kairos: ks.state,
		fixPoints: config.fixPoints,
		globalPoints: globalPoints(config),
		globalPointsCap: config.globalPointsCap
	};
};

export const actions: Actions = {
	fix: async ({ request, locals }) => {
		const f = await request.formData();
		const res = await attempt(async () => {
			rateLimit(locals.user!.id, 'fix');
			return submitFix(locals.user!, {
				assignmentId: num(f, 'assignmentId'),
				prUrl: str(f, 'prUrl'),
				severity: str(f, 'severity') as Severity,
				note: str(f, 'note')
			});
		});
		if ('ok' in res && res.ok)
			res.message = res.result?.globalId
				? 'Fix sent! A reviewer will check it soon.'
				: 'Fix sent! The builder has 24 hours to reply.';
		return res;
	},
	withdraw: async ({ request, locals }) => {
		const f = await request.formData();
		return attempt(() => withdrawFix(locals.user!, num(f, 'bugId')), 'Fix withdrawn.');
	},
	ship: async ({ request, locals }) => {
		const f = await request.formData();
		const file = f.get('screenshot');
		return attempt(async () => {
			rateLimit(locals.user!.id, 'shipFixes');
			return shipFixes(locals.user!, num(f, 'assignmentId'), {
				forkUrl: str(f, 'forkUrl'),
				demoUrl: str(f, 'demoUrl'),
				project: str(f, 'project'),
				kairosProject: str(f, 'kairosProject'),
				note: str(f, 'note'),
				screenshot: file instanceof File && file.size > 0 ? file : null
			});
		}, 'Fixes shipped! A reviewer will check them and approve your hours.');
	}
};
