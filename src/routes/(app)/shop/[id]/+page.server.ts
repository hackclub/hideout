import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.js';
import { forSale, placeOrder } from '#lib/server/game/shop.js';
import { questFor, unlockedQuestIds } from '#lib/server/game/quests.js';
import { gameState } from '#lib/server/game/season.js';
import { attempt, num, str } from '#lib/server/actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const [item] = await db
		.select()
		.from(schema.items)
		.where(eq(schema.items.id, Number(params.id)));
	if (!item || !forSale(item)) error(404, 'Not found');
	const quest = await questFor(item.questId);
	const unlocked =
		item.questId === null || (await unlockedQuestIds(locals.user!.id)).has(item.questId);
	const { config } = await gameState();
	return { item, quest, unlocked, acornsPerHour: config.baseAcornsPerHour };
};

export const actions: Actions = {
	order: async ({ request, locals, params }) => {
		const f = await request.formData();
		const result = await attempt(() =>
			placeOrder(locals.user!, Number(params.id), num(f, 'quantity') || 1, str(f, 'note'))
		);
		if ('ok' in result && result.ok) redirect(303, '/shop/orders?placed=1');
		return result;
	}
};
