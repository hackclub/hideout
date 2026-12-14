import { requireAdmin } from '#lib/server/guards.js';
import { queueUnified, retryUnified, unifiedRows } from '#lib/server/game/admin.js';
import { flushUnified, outboxPreview } from '#lib/server/game/unified.js';
import { HOURS_FIELD } from '#lib/game/unified.js';
import { logAudit } from '#lib/server/audit.js';
import { attempt, num } from '#lib/server/actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	const rows = await unifiedRows();
	return {
		rows: await Promise.all(
			rows.map(async (r) => {
				if (r.o.state === 'sent') return { ...r, check: null };
				const p = await outboxPreview(r.o);
				return {
					...r,
					check: p && {
						warnings: p.warnings.length,
						edited: Object.keys(r.o.overrides ?? {}).length,
						hours: Number(p.fields[HOURS_FIELD])
					}
				};
			})
		)
	};
};

export const actions: Actions = {
	retry: async ({ request, locals }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(
			() => retryUnified(me, num(f, 'id') || null),
			'Queued again. It goes out on the next timer run.'
		);
	},
	queue: async ({ request, locals }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		return attempt(
			() => queueUnified(me, num(f, 'id') || null),
			'Queued. It goes out on the next timer run.'
		);
	},
	send: async ({ locals }) => {
		const me = requireAdmin(locals);
		return attempt(async () => {
			await flushUnified();
			await logAudit(me.id, 'unified.flush');
		}, 'Sent what was queued.');
	}
};
