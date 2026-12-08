import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import { db, schema, type Tx } from '../db/index.js';

export function activeQuests() {
	return db
		.select()
		.from(schema.quests)
		.where(eq(schema.quests.active, true))
		.orderBy(asc(schema.quests.sort), asc(schema.quests.id));
}

export function shipQuests(shipId: number, tx: Tx | typeof db = db) {
	return tx
		.select({
			id: schema.questEntries.id,
			questId: schema.questEntries.questId,
			status: schema.questEntries.status,
			title: schema.quests.title,
			description: schema.quests.description
		})
		.from(schema.questEntries)
		.innerJoin(schema.quests, eq(schema.quests.id, schema.questEntries.questId))
		.where(eq(schema.questEntries.shipId, shipId))
		.orderBy(asc(schema.quests.sort), asc(schema.quests.id));
}

export async function unlockedQuestIds(userId: number, tx: Tx | typeof db = db) {
	const rows = await tx
		.selectDistinct({ questId: schema.questEntries.questId })
		.from(schema.questEntries)
		.where(and(eq(schema.questEntries.userId, userId), eq(schema.questEntries.status, 'approved')));
	return new Set(rows.map((r) => r.questId));
}

export async function questFor(questId: number | null, tx: Tx | typeof db = db) {
	if (questId === null) return null;
	const [quest] = await tx
		.select({
			id: schema.quests.id,
			title: schema.quests.title,
			description: schema.quests.description
		})
		.from(schema.quests)
		.where(eq(schema.quests.id, questId));
	return quest ?? null;
}

// Only pending picks change here. Decided ones stay as the reviewer left them.
export async function syncQuestPicks(tx: Tx, shipId: number, userId: number, picked: number[]) {
	const valid = picked.length
		? (
				await tx
					.select({ id: schema.quests.id })
					.from(schema.quests)
					.where(and(eq(schema.quests.active, true), inArray(schema.quests.id, picked)))
			).map((q) => q.id)
		: [];
	await tx
		.delete(schema.questEntries)
		.where(
			and(
				eq(schema.questEntries.shipId, shipId),
				eq(schema.questEntries.status, 'pending'),
				valid.length ? notInArray(schema.questEntries.questId, valid) : undefined
			)
		);
	if (valid.length)
		await tx
			.insert(schema.questEntries)
			.values(valid.map((questId) => ({ questId, shipId, userId })))
			.onConflictDoNothing();
}
