import { and, asc, eq, gt, inArray, isNotNull, isNull, ne, notInArray, or } from 'drizzle-orm';
import { db, schema, type Tx } from '../db/index.js';
import { now } from '../clock.js';

function openFor(shipId: number | null) {
	const open = or(isNull(schema.quests.closesAt), gt(schema.quests.closesAt, now()));
	if (shipId === null) return open;
	const picked = db
		.select({ id: schema.questEntries.questId })
		.from(schema.questEntries)
		.where(eq(schema.questEntries.shipId, shipId));
	return or(open, inArray(schema.quests.id, picked));
}

// Flat quests can be done once. A rejected ship frees it up again.
async function usedFlatQuestIds(userId: number, shipId: number | null, tx: Tx | typeof db = db) {
	const rows = await tx
		.select({ questId: schema.questEntries.questId })
		.from(schema.questEntries)
		.innerJoin(schema.quests, eq(schema.quests.id, schema.questEntries.questId))
		.where(
			and(
				eq(schema.questEntries.userId, userId),
				isNotNull(schema.quests.flatAcornsPerHour),
				ne(schema.questEntries.status, 'rejected'),
				shipId === null ? undefined : ne(schema.questEntries.shipId, shipId)
			)
		);
	return new Set(rows.map((r) => r.questId));
}

export async function activeQuests(userId: number, shipId: number | null = null) {
	const [rows, used] = await Promise.all([
		db
			.select()
			.from(schema.quests)
			.where(and(eq(schema.quests.active, true), openFor(shipId)))
			.orderBy(asc(schema.quests.sort), asc(schema.quests.id)),
		usedFlatQuestIds(userId, shipId)
	]);
	return rows.filter((q) => !used.has(q.id));
}

export function shipQuests(shipId: number, tx: Tx | typeof db = db) {
	return tx
		.select({
			id: schema.questEntries.id,
			questId: schema.questEntries.questId,
			status: schema.questEntries.status,
			title: schema.quests.title,
			description: schema.quests.description,
			flatAcornsPerHour: schema.quests.flatAcornsPerHour
		})
		.from(schema.questEntries)
		.innerJoin(schema.quests, eq(schema.quests.id, schema.questEntries.questId))
		.where(eq(schema.questEntries.shipId, shipId))
		.orderBy(asc(schema.quests.sort), asc(schema.quests.id));
}

export async function flatShipIds(shipIds: number[], tx: Tx | typeof db = db) {
	if (!shipIds.length) return new Set<number>();
	const rows = await tx
		.select({ shipId: schema.questEntries.shipId })
		.from(schema.questEntries)
		.innerJoin(schema.quests, eq(schema.quests.id, schema.questEntries.questId))
		.where(
			and(
				inArray(schema.questEntries.shipId, shipIds),
				isNotNull(schema.quests.flatAcornsPerHour),
				ne(schema.questEntries.status, 'rejected')
			)
		);
	return new Set(rows.map((r) => r.shipId));
}

export async function pickedFlatQuest(
	tx: Tx,
	userId: number,
	shipId: number | null,
	picked: number[]
) {
	if (!picked.length) return null;
	const [quest] = await tx
		.select()
		.from(schema.quests)
		.where(
			and(
				eq(schema.quests.active, true),
				inArray(schema.quests.id, picked),
				openFor(shipId),
				isNotNull(schema.quests.flatAcornsPerHour)
			)
		);
	if (!quest) return null;
	const used = await usedFlatQuestIds(userId, shipId, tx);
	return { ...quest, used: used.has(quest.id) };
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
					.where(
						and(eq(schema.quests.active, true), inArray(schema.quests.id, picked), openFor(shipId))
					)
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
