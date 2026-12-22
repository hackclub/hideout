import { TZ } from './time.js';

type Tone = 'ok' | 'bad' | 'warn' | 'info' | 'plain';

export const shipStamp: Record<string, { text: string; tone: Tone }> = {
	pending: { text: 'In review', tone: 'info' },
	approved: { text: 'Approved', tone: 'ok' },
	changes: { text: 'Needs changes', tone: 'warn' },
	rejected: { text: 'Not accepted', tone: 'bad' }
};

export const questStamp: Record<string, { text: string; tone: Tone }> = {
	pending: { text: 'In review', tone: 'info' },
	approved: { text: 'Approved', tone: 'ok' },
	rejected: { text: 'Not accepted', tone: 'bad' }
};

export const goalStamp: Record<string, { text: string; tone: Tone }> = {
	open: { text: 'Open', tone: 'info' },
	shipped: { text: 'In review', tone: 'info' },
	won: { text: 'Hit', tone: 'ok' },
	missed: { text: 'Missed', tone: 'bad' },
	cancelled: { text: 'Dropped', tone: 'plain' },
	rejected: { text: 'Missed', tone: 'bad' }
};

export const bugStamp: Record<string, { text: string; tone: Tone }> = {
	waiting: { text: 'Waiting on builder', tone: 'info' },
	accepted: { text: 'Accepted', tone: 'ok' },
	disputed: { text: 'Disputed', tone: 'warn' },
	merged: { text: 'Merged', tone: 'ok' },
	invalid: { text: 'Not a bug', tone: 'bad' },
	duplicate: { text: 'Duplicate', tone: 'plain' },
	withdrawn: { text: 'Withdrawn', tone: 'plain' }
};

export const globalBugStamp: Record<string, { text: string; tone: Tone }> = {
	...bugStamp,
	waiting: { text: 'In review', tone: 'info' }
};

export const orderStamp: Record<string, { text: string; tone: Tone }> = {
	pending: { text: 'Pending', tone: 'info' },
	approved: { text: 'Approved', tone: 'ok' },
	fulfilled: { text: 'Sent', tone: 'ok' },
	rejected: { text: 'Declined', tone: 'bad' },
	cancelled: { text: 'Cancelled', tone: 'plain' }
};

export function targetStamp(
	status: string,
	fixes: { status: string }[],
	global = false
): { text: string; tone: Tone } {
	if (status === 'void') return { text: 'Closed', tone: 'bad' };
	const done = fixes.filter((f) => f.status === (global ? 'accepted' : 'merged')).length;
	if (done)
		return {
			text: `${done} ${done === 1 ? 'fix' : 'fixes'} ${global ? 'counted' : 'merged'}`,
			tone: 'ok'
		};
	if (fixes.some((f) => ['waiting', 'accepted', 'disputed'].includes(f.status)))
		return { text: 'Fix sent', tone: 'info' };
	return { text: 'No fixes yet', tone: 'plain' };
}

export const sevTone: Record<string, Tone> = { minor: 'plain', major: 'warn', critical: 'bad' };

export function acorns(n: number) {
	return Math.floor(n).toLocaleString();
}

export function when(d: Date | string) {
	return (
		new Date(d).toLocaleString('en-US', {
			timeZone: TZ,
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		}) + ' ET'
	);
}

export function day(d: Date | string) {
	return new Date(d).toLocaleDateString('en-US', {
		timeZone: TZ,
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
}
