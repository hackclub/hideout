import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/guards.js';
import { editUnified, queueUnified, retryUnified, unifiedRows } from '#lib/server/game/admin.js';
import { outboxPreview } from '#lib/server/game/unified.js';
import { UNIFIED_KEY, fieldText } from '#lib/game/unified.js';
import { attempt, str } from '#lib/server/actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	const id = Number(params.id);
	const [row] = Number.isInteger(id) ? await unifiedRows(id) : [];
	if (!row) error(404, 'Row not found');
	const p = row.o.state === 'sent' ? null : await outboxPreview(row.o);
	return {
		...row,
		preview: p && {
			key: String(p.fields[UNIFIED_KEY]),
			warnings: p.warnings,
			fields: Object.keys(p.computed)
				.filter((k) => k !== UNIFIED_KEY)
				.map((k) => ({
					key: k,
					original: fieldText(k, p.computed[k]),
					value: fieldText(k, p.fields[k])
				}))
		}
	};
};

export const actions: Actions = {
	edit: async ({ request, locals, params }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		const texts: Record<string, string> = {};
		for (const k of f.keys()) texts[k] = str(f, k);
		return attempt(() => editUnified(me, Number(params.id), texts), 'Saved.');
	},
	queue: async ({ locals, params }) => {
		const me = requireAdmin(locals);
		return attempt(
			() => queueUnified(me, Number(params.id)),
			'Queued. It goes out on the next timer run.'
		);
	},
	retry: async ({ locals, params }) => {
		const me = requireAdmin(locals);
		return attempt(
			() => retryUnified(me, Number(params.id)),
			'Queued again. It goes out on the next timer run.'
		);
	}
};
