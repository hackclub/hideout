import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db, schema, type Tx } from '../db/index.js';
import { config } from '../config.js';
import * as hackatime from '../services/hackatime.js';
import * as kairos from '../services/kairos.js';
import * as noor from '../services/noor.js';
import { noorBeat, noorReview, noorShip, type NoorEvent } from '../../game/noor.js';
import { logAudit } from '../audit.js';
import { shipQuests } from './quests.js';
import { reviewShip } from './ships.js';

const n = schema.noorShips;
const ev = schema.noorEvents;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 500);

export async function syncNoor() {
	if (!noor.enabled()) return;
	await pullEvents();
	await applyEvents();
	await withdrawDecided();
	await sendWaiting();
}

async function pullEvents() {
	for (;;) {
		const [last] = await db.select({ id: ev.eventId }).from(ev).orderBy(desc(ev.id)).limit(1);
		const page = await noor.events(last?.id ?? null);
		if (page.events.length)
			await db
				.insert(ev)
				.values(page.events.map((payload) => ({ eventId: payload.id, payload })))
				.onConflictDoNothing();
		if (!page.more) return;
	}
}

async function applyEvents() {
	const waiting = await db
		.select()
		.from(ev)
		.where(isNull(ev.doneAt))
		.orderBy(asc(ev.id))
		.limit(100);
	for (const row of waiting) {
		try {
			await db.transaction(async (tx) => {
				const outcome = await applyEvent(tx, row.payload);
				await tx
					.update(ev)
					.set({ doneAt: new Date(), outcome, error: null })
					.where(eq(ev.id, row.id));
			});
		} catch (e) {
			console.error('[noor]', row.eventId, e);
			await db
				.update(ev)
				.set({ error: message(e) })
				.where(eq(ev.id, row.id));
			await db
				.update(n)
				.set({ error: message(e) })
				.where(eq(n.noorId, row.payload.ship.id));
		}
	}
}

async function applyEvent(tx: Tx, event: NoorEvent) {
	const { review } = event;
	if (event.type !== 'review.decided' || !review) return 'nothing to do';
	const [sent] = await tx.select().from(n).where(eq(n.noorId, event.ship.id));
	if (!sent) return 'not the ship in review';
	const [ship] = await tx
		.select()
		.from(schema.ships)
		.where(eq(schema.ships.id, sent.shipId))
		.for('update');
	await tx.update(n).set({ open: false, error: null }).where(eq(n.shipId, ship.id));
	if (ship.status !== 'pending' || ship.createdAt.getTime() !== sent.shippedAt.getTime())
		return 'already decided in Hideout';

	const slackId = review.reviewer?.slack_id;
	const [reviewer] = slackId
		? await tx.select().from(schema.users).where(eq(schema.users.slackId, slackId))
		: [];
	await reviewShip(reviewer ?? null, ship.id, noorReview(review), tx);
	await logAudit(
		reviewer?.id ?? null,
		'ship.decided_in_noor',
		{ type: 'ship', id: ship.id },
		{
			review: review.id,
			automatic: review.automatic,
			reviewer: review.reviewer?.display_name ?? null
		},
		tx
	);
	return review.decision;
}

async function withdrawDecided() {
	const rows = await db
		.select({ row: n, ship: schema.ships })
		.from(n)
		.innerJoin(schema.ships, eq(schema.ships.id, n.shipId))
		.where(eq(n.open, true));
	for (const { row, ship } of rows) {
		if (ship.status === 'pending') continue;
		await track(row.shipId, async () => {
			await noor.withdraw(ship.projectId);
			await db.update(n).set({ open: false, error: null }).where(eq(n.shipId, row.shipId));
		});
	}
}

async function sendWaiting() {
	const rows = await db
		.select({
			ship: schema.ships,
			project: schema.projects,
			round: { number: schema.rounds.number },
			maker: schema.users,
			sent: n
		})
		.from(schema.ships)
		.innerJoin(schema.projects, eq(schema.projects.id, schema.ships.projectId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId))
		.innerJoin(schema.users, eq(schema.users.id, schema.ships.userId))
		.leftJoin(n, eq(n.shipId, schema.ships.id))
		.where(eq(schema.ships.status, 'pending'))
		.orderBy(asc(schema.ships.createdAt));
	for (const { sent, ...r } of rows) {
		const shippedAt = r.ship.createdAt;
		if (sent?.noorId && sent.shippedAt.getTime() === shippedAt.getTime()) continue;
		await db
			.insert(n)
			.values({ shipId: r.ship.id, shippedAt })
			.onConflictDoUpdate({
				target: n.shipId,
				set: { shippedAt, noorId: null, beatsAt: null, beatsTries: 0 }
			});
		await track(r.ship.id, async () => {
			if (!r.maker.slackId) throw new Error('The maker has no Slack ID.');
			const quests = (await shipQuests(r.ship.id)).filter(
				(q) => q.flatAcornsPerHour === null && q.status === 'pending'
			);
			const noorId = await noor.putShip(
				r.ship.projectId,
				noorShip({
					...r,
					appUrl: config.appUrl,
					kairosUser: r.ship.kairosProjects.length ? await kairosUser(r.maker) : null,
					quests: quests.map((q) => ({ id: q.questId, title: q.title, description: q.description }))
				})
			);
			await db
				.update(n)
				.set({ noorId, open: true, error: null, syncedAt: new Date() })
				.where(and(eq(n.shipId, r.ship.id), eq(n.shippedAt, shippedAt)));
		});
	}
}

const beatTries = 10;
const beatRows = 1000;

export async function sendHeartbeats() {
	if (!noor.enabled()) return;
	const [row] = await db
		.select({
			ship: schema.ships,
			from: schema.rounds.buildStartsAt,
			maker: schema.users,
			tries: n.beatsTries
		})
		.from(n)
		.innerJoin(schema.ships, eq(schema.ships.id, n.shipId))
		.innerJoin(schema.rounds, eq(schema.rounds.id, schema.ships.roundId))
		.innerJoin(schema.users, eq(schema.users.id, schema.ships.userId))
		.where(and(eq(n.open, true), isNotNull(n.noorId), isNull(n.beatsAt)))
		.orderBy(asc(n.beatsTries), asc(n.syncedAt))
		.limit(1);
	if (!row) return;
	const { ship, maker, from, tries } = row;
	const same = and(eq(n.shipId, ship.id), eq(n.shippedAt, ship.createdAt));
	try {
		let found = 0;
		if (ship.hackatimeProjects.length) {
			const start = ship.hoursFrom ?? from;
			for await (const beats of hackatime.heartbeats(
				maker,
				ship.hackatimeProjects,
				start,
				ship.createdAt
			))
				for (let i = 0; i < beats.length; i += beatRows) {
					const rows = beats.slice(i, i + beatRows).map(noorBeat);
					await noor.addHeartbeats(ship.projectId, { rows });
					found += rows.length;
				}
			if (!found) await noor.addHeartbeats(ship.projectId, { unavailable: true });
		}
		await db.update(n).set({ beatsAt: new Date() }).where(same);
	} catch (e) {
		const over = e instanceof hackatime.NoAccess || tries + 1 >= beatTries;
		await db
			.update(n)
			.set({ beatsTries: tries + 1 })
			.where(same);
		if (!over) throw e;
		console.error('[noor heartbeats]', ship.id, message(e));
		await noor.addHeartbeats(ship.projectId, { unavailable: true });
		await db.update(n).set({ beatsAt: new Date() }).where(same);
	}
}

async function kairosUser(maker: typeof schema.users.$inferSelect) {
	return (await kairos.identFor(maker)) ?? maker.slackId;
}

async function track(shipId: number, fn: () => Promise<void>) {
	try {
		await fn();
	} catch (e) {
		await db
			.update(n)
			.set({ error: message(e) })
			.where(eq(n.shipId, shipId));
	}
}

export async function shipNoor(shipId: number) {
	if (!noor.enabled()) return null;
	const [row] = await db.select().from(n).where(eq(n.shipId, shipId));
	return {
		url: row?.open && row.noorId ? noor.shipUrl(row.noorId) : null,
		error: row?.error ?? null
	};
}
