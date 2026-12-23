import { error, redirect } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/guards.js';
import {
	clearKairosExempt,
	editProject,
	projectDetail,
	reopenShip,
	setKairosExempt
} from '#lib/server/game/admin.js';
import { deleteProject, GameError } from '#lib/server/game/ships.js';
import { attempt, str } from '#lib/server/actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	const id = Number(params.id);
	const detail = Number.isInteger(id) ? await projectDetail(id) : null;
	if (!detail) error(404, 'Project not found');
	return detail;
};

const lines = (f: FormData, key: string) =>
	str(f, key)
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

export const actions: Actions = {
	edit: async ({ request, locals, params }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(
			() =>
				editProject(me, Number(params.id), {
					name: str(f, 'name'),
					description: str(f, 'description'),
					repoUrl: str(f, 'repoUrl'),
					demoUrl: str(f, 'demoUrl'),
					updateDescription: str(f, 'updateDescription'),
					hackatimeProjects: lines(f, 'hackatime'),
					kairosProjects: lines(f, 'kairos'),
					screenshots: ['screenshot1', 'screenshot2'].map((key) => {
						const file = f.get(key);
						return file instanceof File && file.size > 0 ? file : null;
					}),
					removeScreenshots: ['remove1', 'remove2'].map((key) => f.get(key) === 'on')
				}),
			'Saved.'
		);
	},
	exempt: async ({ request, locals, params }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(
			() => setKairosExempt(me, Number(params.id), str(f, 'reason')),
			'They can ship without Kairos now.'
		);
	},
	unexempt: async ({ locals, params }) => {
		const me = requireAdmin(locals);
		return attempt(
			() => clearKairosExempt(me, Number(params.id)),
			'Exception removed. Kairos is needed again.'
		);
	},
	reopen: async ({ request, locals, params }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(
			() => reopenShip(me, Number(params.id), str(f, 'note')),
			'Reopened. They can edit it and ship again.'
		);
	},
	delete: async ({ request, locals, params }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(async () => {
			if (f.get('confirm') !== 'yes') throw new GameError('Tick the box to confirm first.');
			await deleteProject(me, Number(params.id), true);
			redirect(303, '/admin/projects');
		});
	}
};
