export type TelescreenProject = {
	id: string;
	externalId: string | null;
	state: string;
	creditedSeconds: number | null;
	review: {
		result: string | null;
		note: string | null;
		fields?: Record<string, unknown> | null;
		at?: string | null;
	} | null;
	outcome: { status: string; reason?: string | null; at?: string | null } | null;
};

export type TelescreenRow = {
	sent: boolean;
	state: string | null;
	result: string | null;
	note: string | null;
	deductHours: number | null;
	creditedHours: number | null;
	error: string | null;
};

type Person = { slackId: string | null; hackatimeUserId: string | null };

export type Submission = {
	name: string;
	kind: 'hackatime';
	codeUrl: string;
	demoUrl?: string;
	submitter: { slackId?: string; hackatimeId?: string };
	hackatimeProjects: string[];
	window: { start: string; end: string };
	externalId: string;
};

function submitter(u: Person) {
	const out: Submission['submitter'] = {};
	if (u.slackId) out.slackId = u.slackId;
	if (u.hackatimeUserId && /^\d+$/.test(u.hackatimeUserId)) out.hackatimeId = u.hackatimeUserId;
	return out.slackId || out.hackatimeId ? out : null;
}

function submission(
	externalId: string,
	name: string,
	codeUrl: string,
	demoUrl: string | null,
	user: Person,
	projects: string[],
	start: Date,
	end: Date
): Submission | null {
	const who = submitter(user);
	if (!who) return null;
	return {
		name,
		kind: 'hackatime',
		codeUrl,
		...(demoUrl ? { demoUrl } : {}),
		submitter: who,
		hackatimeProjects: projects,
		window: { start: start.toISOString(), end: end.toISOString() },
		externalId
	};
}

export function shipSubmission(s: {
	ship: {
		id: number;
		repoUrl: string;
		demoUrl: string | null;
		hackatimeProjects: string[];
		hoursFrom: Date | null;
		createdAt: Date;
	};
	name: string;
	user: Person;
	buildStartsAt: Date;
}) {
	const { ship } = s;
	return submission(
		`ship-${ship.id}`,
		s.name,
		ship.repoUrl,
		ship.demoUrl,
		s.user,
		ship.hackatimeProjects,
		ship.hoursFrom ?? s.buildStartsAt,
		ship.createdAt
	);
}

export function fixSubmission(f: {
	assignmentId: number;
	target: string;
	forkUrl: string;
	demoUrl: string | null;
	hackatimeProject: string;
	user: Person;
	from: Date;
	until: Date;
}) {
	return submission(
		`fix-${f.assignmentId}`,
		`${f.target} fixes`,
		f.forkUrl,
		f.demoUrl,
		f.user,
		[f.hackatimeProject],
		f.from,
		f.until
	);
}

export function telescreenFields(p: TelescreenProject) {
	const deduct = Number(p.review?.fields?.deflateHours);
	const at = p.review?.at ?? p.outcome?.at;
	return {
		state: p.state,
		result: p.review?.result ?? null,
		note: p.review?.note?.trim() || p.outcome?.reason?.trim() || null,
		deductHours: Number.isFinite(deduct) && deduct > 0 ? deduct : null,
		creditedHours:
			typeof p.creditedSeconds === 'number' ? Math.round(p.creditedSeconds / 36) / 100 : null,
		outcome: p.outcome?.status ?? null,
		reviewedAt: at ? new Date(at) : null
	};
}

const results: Record<string, string> = {
	pass: 'Pass',
	pass_with_deduction: 'Pass with a deduction',
	fraud: 'Fraud',
	could_not_review: "Couldn't review"
};

export function telescreenLabel(row: Pick<TelescreenRow, 'state' | 'result'>) {
	if (row.state === 'withdrawn') return 'Withdrawn';
	return (row.result && results[row.result]) || 'Waiting for review';
}
