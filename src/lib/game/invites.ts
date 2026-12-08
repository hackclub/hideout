export const INVITER_ACORNS = 10;
export const SIGNUP_ACORNS = 2;
export const SIGNUP_BONUS_FROM = new Date('2026-12-08T00:00:00Z');
export const FRIEND_ACORNS = 5;
export const INVITE_COOKIE_DAYS = 30;

export function inviteUrl(appUrl: string, code: string) {
	return `${appUrl}/?ref=${code}`;
}

export function firstName(u: { firstName: string | null; name: string }) {
	return u.firstName?.trim() || u.name.trim().split(/\s+/)[0];
}
