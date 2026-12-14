import { asc, eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.js';
import { unlockedQuestIds } from '#lib/server/game/quests.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const rows = await db
		.select({
			item: schema.items,
			quest: { title: schema.quests.title, description: schema.quests.description }
		})
		.from(schema.items)
		.leftJoin(schema.quests, eq(schema.quests.id, schema.items.questId))
		.where(eq(schema.items.active, true))
		.orderBy(asc(schema.items.sort), asc(schema.items.id));
		
	const unlocked = await unlockedQuestIds(locals.user!.id);
	const items = rows.map(({ item, quest }) => ({
		...item,
		quest: item.questId === null ? null : quest,
		unlocked: item.questId === null || unlocked.has(item.questId)
	}));
	return { items };
};
