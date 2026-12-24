import type { Cookies } from '@sveltejs/kit';
import { and, eq, ne, sql } from 'drizzle-orm';
import { db, schema, type Tx } from './db/index.js';
import { config } from './config.js';
import { notify } from './notify.js';
import {
	FRIEND_ACORNS,
	INVITE_COOKIE_DAYS,
	INVITER_ACORNS,
	SIGNUP_ACORNS,
	SIGNUP_BONUS_FROM
} from '../game/invites.js';

export const INVITE_COOKIE = 'hideout_ref';

export async function inviterByCode(code: string) {
	if (!/^[a-z0-9]{1,32}$/.test(code)) return null;
	const [u] = await db
		.select({
			id: schema.users.id,
			name: schema.users.name,
			firstName: schema.users.firstName,
			banned: schema.users.banned
		})
		.from(schema.users)
		.where(eq(schema.users.inviteCode, code));
	return u && !u.banned ? u : null;
}

export async function rememberInvite(cookies: Cookies, url: URL) {
	const code = url.searchParams.get('ref');
	if (!code || !(await inviterByCode(code))) return;
	cookies.set(INVITE_COOKIE, code, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production' && config.appUrl.startsWith('https'),
		maxAge: INVITE_COOKIE_DAYS * 86400
	});
}

export async function inviteCounts(userId: number) {
	const [{ joined }] = await db
		.select({ joined: sql<number>`count(*)::int` })
		.from(schema.users)
		.where(eq(schema.users.invitedBy, userId));
	const [{ shipped }] = await db
		.select({ shipped: sql<number>`count(*)::int` })
		.from(schema.ledger)
		.where(
			and(
				eq(schema.ledger.userId, userId),
				eq(schema.ledger.reason, 'referral'),
				eq(schema.ledger.refType, 'inviter')
			)
		);
	return { joined, shipped };
}

export async function notifyJoined(inviterId: number, friendId: number) {
	await notify(inviterId, {
		kind: 'invite.joined',
		title: 'A friend joined with your invite link!',
		body: `You'll get ${SIGNUP_ACORNS} acorns once they verify with Hack Club, and ${INVITER_ACORNS - SIGNUP_ACORNS} more when their first project is approved.`,
		link: '/settings',
		dedupeKey: `invite.joined.${friendId}`
	});
}

type Friend = {
	id: number;
	invitedBy: number | null;
	verification: string;
	banned: boolean;
	createdAt: Date;
};

export async function paySignupReferral(friend: Friend, justJoined: boolean) {
	if (
		!friend.invitedBy ||
		friend.banned ||
		friend.verification !== 'verified' ||
		friend.createdAt < SIGNUP_BONUS_FROM
	)
		return false;
	const inviterId = friend.invitedBy;
	return db.transaction(async (tx) => {
		const [inviter] = await tx
			.select({ banned: schema.users.banned })
			.from(schema.users)
			.where(eq(schema.users.id, inviterId));
		if (!inviter || inviter.banned) return false;
		const [shipPaid] = await tx
			.select({ id: schema.ledger.id })
			.from(schema.ledger)
			.where(
				and(
					eq(schema.ledger.reason, 'referral'),
					eq(schema.ledger.refType, 'inviter'),
					eq(schema.ledger.refId, friend.id)
				)
			);
		if (shipPaid) return false;
		const [paid] = await tx
			.insert(schema.ledger)
			.values({
				userId: inviterId,
				amount: SIGNUP_ACORNS,
				reason: 'referral',
				refType: 'signup',
				refId: friend.id
			})
			.onConflictDoNothing()
			.returning({ id: schema.ledger.id });
		if (!paid) return false;
		const more = `You'll get ${INVITER_ACORNS - SIGNUP_ACORNS} more when their first project is approved.`;
		await notify(
			inviterId,
			justJoined
				? {
						kind: 'invite.joined',
						title: 'A friend joined with your invite link!',
						body: `+${SIGNUP_ACORNS} acorns added to your stash. ${more}`,
						link: '/shop',
						dedupeKey: `invite.joined.${friend.id}`
					}
				: {
						kind: 'invite.verified',
						title: 'Your friend verified with Hack Club!',
						body: `+${SIGNUP_ACORNS} acorns added to your stash. ${more}`,
						link: '/shop',
						dedupeKey: `invite.verified.${friend.id}`
					},
			tx
		);
		return true;
	});
}

export async function payReferral(
	tx: Tx,
	ship: { id: number; userId: number },
	actorId: number | null
) {
	const [friend] = await tx
		.select({ invitedBy: schema.users.invitedBy, banned: schema.users.banned })
		.from(schema.users)
		.where(eq(schema.users.id, ship.userId));
	if (!friend?.invitedBy || friend.banned) return 0;
	const [inviter] = await tx
		.select({ banned: schema.users.banned })
		.from(schema.users)
		.where(eq(schema.users.id, friend.invitedBy));
	if (!inviter || inviter.banned) return 0;
	const [earlier] = await tx
		.select({ id: schema.ships.id })
		.from(schema.ships)
		.where(
			and(
				eq(schema.ships.userId, ship.userId),
				eq(schema.ships.status, 'approved'),
				ne(schema.ships.id, ship.id)
			)
		)
		.limit(1);
	if (earlier) return 0;

	const [signup] = await tx
		.select({ amount: schema.ledger.amount })
		.from(schema.ledger)
		.where(
			and(
				eq(schema.ledger.reason, 'referral'),
				eq(schema.ledger.refType, 'signup'),
				eq(schema.ledger.refId, ship.userId)
			)
		);
	const inviterAcorns = INVITER_ACORNS - (signup?.amount ?? 0);
	const [paid] = await tx
		.insert(schema.ledger)
		.values({
			userId: friend.invitedBy,
			amount: inviterAcorns,
			reason: 'referral',
			refType: 'inviter',
			refId: ship.userId,
			actorId
		})
		.onConflictDoNothing()
		.returning({ id: schema.ledger.id });
	if (!paid) return 0;
	await tx
		.insert(schema.ledger)
		.values({
			userId: ship.userId,
			amount: FRIEND_ACORNS,
			reason: 'referral',
			refType: 'invitee',
			refId: ship.userId,
			actorId
		})
		.onConflictDoNothing();
	await notify(
		friend.invitedBy,
		{
			kind: 'invite.shipped',
			title: 'Your friend shipped their first project!',
			body: `+${inviterAcorns} acorns added to your stash.`,
			link: '/shop',
			dedupeKey: `invite.shipped.${ship.userId}`
		},
		tx
	);
	return FRIEND_ACORNS;
}
