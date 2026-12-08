import { etDay } from './time.js';

export type Qi = { features: string; deflation: string; notes: string };

export type UnifiedInput = {
	appUrl: string;
	ship: {
		id: number;
		repoUrl: string;
		demoUrl: string | null;
		commitSha: string;
		screenshots: string[];
		hackatimeProjects: string[];
		kairosProjects: string[];
		claimedHours: number;
		approvedHours: number | null;
		reviewNote: string | null;
		reviewedAt: Date | null;
		createdAt: Date;
		hoursFrom?: Date | null;
	};
	qi: Qi | null;
	user: {
		name: string;
		firstName: string | null;
		lastName: string | null;
		email: string;
		birthday: string | null;
		githubLogin: string | null;
		hackatimeUserId: string | null;
		address: {
			line1: string;
			line2?: string;
			city: string;
			state?: string;
			postcode: string;
			country: string;
		} | null;
	};
	project: { description: string; updateDescription: string | null };
	season: { name: string };
	round: { number: number; buildStartsAt: Date };
	reviewer: { name: string } | null;
};

const day = (d: Date) => etDay(d);

// The gitbook wants M/D/YYYY in the Hackatime range field.
function mdy(d: Date | string) {
	const [y, m, dd] = (typeof d === 'string' ? d : etDay(d)).split('-').map(Number);
	return `${m}/${dd}/${y}`;
}

export function absoluteUrl(url: string, appUrl: string) {
	return /^https?:\/\//i.test(url) ? url : `${appUrl}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function splitName(user: UnifiedInput['user']) {
	const [first, ...rest] = user.name.trim().split(' ');
	return {
		firstName: user.firstName || first || user.name,
		lastName: user.lastName || rest.join(' ')
	};
}

export function ageOn(birthday: string, d: Date) {
	const on = etDay(d);
	const age = Number(on.slice(0, 4)) - Number(birthday.slice(0, 4));
	return on.slice(5) < birthday.slice(5) ? age - 1 : age;
}

// Unified checks age when they review, which can be after an 18 year old's 19th birthday.
function ageNote(birthday: string | null, workedUntil: Date, what: string) {
	if (!birthday || ageOn(birthday, workedUntil) !== 18) return undefined;
	const turns = `${Number(birthday.slice(0, 4)) + 19}${birthday.slice(4)}`;
	return `They were 18 when ${what} on ${mdy(workedUntil)}, so it counts even if they're 19 when this is reviewed (they turn 19 on ${mdy(turns)}).`;
}

function userFields(user: UnifiedInput['user']) {
	const { firstName, lastName } = splitName(user);
	return {
		'First Name': firstName,
		'Last Name': lastName,
		Email: user.email,
		Birthday: user.birthday ?? undefined,
		'Address (Line 1)': user.address?.line1,
		'Address (Line 2)': user.address?.line2,
		City: user.address?.city,
		'State / Province': user.address?.state,
		'ZIP / Postal Code': user.address?.postcode,
		Country: user.address?.country,
		'GitHub Username': user.githubLogin ?? ''
	};
}

function deflation(claimed: number, approved: number, why: string | null | undefined) {
	if (approved >= claimed) return undefined;
	return [`Deflated from ${claimed} hours to ${approved} hours.`, why?.trim()]
		.filter(Boolean)
		.join(' ');
}

const paragraphs = (...parts: (string | false | null | undefined)[]) =>
	parts.filter(Boolean).join('\n\n');

export function unifiedFields(input: UnifiedInput): Record<string, unknown> {
	const { appUrl, ship, qi, user, project, season, round, reviewer } = input;
	const approved = ship.approvedHours ?? 0;
	const from = ship.hoursFrom ?? round.buildStartsAt;
	const range = `${mdy(from)}-${mdy(ship.createdAt)}`;
	return {
		hideout_ship_id: String(ship.id),
		...userFields(user),
		'Code URL': ship.repoUrl,
		'Playable URL': ship.demoUrl ?? ship.repoUrl,
		Description: project.description,
		Screenshot: ship.screenshots.length
			? ship.screenshots.map((url) => ({ url: absoluteUrl(url, appUrl) }))
			: undefined,
		'Optional - Override Hours Spent': approved,
		'Justification - Hackatime Project Name(s) + Date Range(s)': ship.hackatimeProjects
			.map((p) => `${p} ${range}`)
			.join(', '),
		'Justification - Submitter Hackatime ID': user.hackatimeUserId ?? undefined,
		'Justification - Specific Technical Features': qi?.features || undefined,
		'Justification - Deflation Justification': deflation(
			ship.claimedHours,
			approved,
			qi ? qi.deflation : ship.reviewNote
		),
		// Ships approved before the QI box only have the note to the maker.
		'Justification - Additional Justification': paragraphs(
			qi?.notes || ship.reviewNote,
			[
				`Hideout ${season.name}, round ${round.number}. Claimed ${ship.claimedHours}h on Hackatime, approved ${approved}h.`,
				ship.kairosProjects.length && `Kairos projects: ${ship.kairosProjects.join(', ')}`,
				`Reviewed by ${reviewer?.name ?? 'unknown'}${ship.reviewedAt ? ` on ${day(ship.reviewedAt)}` : ''}: ${appUrl}/review/ships/${ship.id}`,
				`Repo at the shipped commit: ${ship.repoUrl}/tree/${ship.commitSha}`,
				`Commit history: ${ship.repoUrl}/commits/${ship.commitSha}`
			]
				.filter(Boolean)
				.join('\n')
		),
		'Optional - Override Duplicate Justification': project.updateDescription
			? `Update to a project started before the season or shipped before. What's new: ${project.updateDescription}\nThe hours only count time since ${mdy(from)}, so nothing is counted twice.`
			: undefined,
		'Optional - Override Age Justification': ageNote(user.birthday, ship.createdAt, 'they shipped')
	};
}

export type UnifiedFixInput = {
	appUrl: string;
	fix: {
		assignmentId: number;
		forkUrl: string;
		demoUrl: string;
		screenshotUrl: string | null;
		hackatimeProject: string;
		hoursFrom: Date;
		claimedHours: number;
		approvedHours: number;
		reviewNote: string | null;
		reviewedAt: Date | null;
	};
	qi: Qi | null;
	target: { shipId: number | null; name: string; repoUrl: string; commitSha: string | null };
	prs: { url: string; title: string; status: string }[];
	user: UnifiedInput['user'];
	season: { name: string };
	round: { number: number; breakStartsAt: Date; breakEndsAt: Date };
	reviewer: { name: string } | null;
};

export function fixDescription({ target, prs, season, round }: UnifiedFixInput) {
	return [
		`Bug fixes for ${target.name} (${target.repoUrl}), made in break week of Hideout ${season.name}, round ${round.number}.`,
		'Fix PRs:',
		...prs.map((p) => `- ${p.url}`)
	].join('\n');
}

export function unifiedFixFields(input: UnifiedFixInput): Record<string, unknown> {
	const { appUrl, fix, qi, target, prs, user, season, round, reviewer } = input;
	return {
		hideout_ship_id: `fix-${fix.assignmentId}`,
		...userFields(user),
		'Code URL': fix.forkUrl,
		'Playable URL': fix.demoUrl,
		Description: fixDescription(input),
		Screenshot: fix.screenshotUrl ? [{ url: absoluteUrl(fix.screenshotUrl, appUrl) }] : undefined,
		'Optional - Override Hours Spent': fix.approvedHours,
		'Justification - Hackatime Project Name(s) + Date Range(s)': `${fix.hackatimeProject} ${mdy(fix.hoursFrom)}-${mdy(round.breakEndsAt)}`,
		'Justification - Submitter Hackatime ID': user.hackatimeUserId ?? undefined,
		'Justification - Specific Technical Features': [
			qi?.features,
			`Fixes to ${target.name}:`,
			...prs.map((p) => `- ${p.title} (${p.url})`)
		]
			.filter(Boolean)
			.join('\n'),
		'Justification - Deflation Justification': deflation(
			fix.claimedHours,
			fix.approvedHours,
			qi ? qi.deflation : fix.reviewNote
		),
		'Justification - Additional Justification': paragraphs(
			qi?.notes || fix.reviewNote,
			[
				`Hideout ${season.name}, round ${round.number}, break week. Claimed ${fix.claimedHours}h on Hackatime, approved ${fix.approvedHours}h. One Hackatime project for this target's fork only.`,
				`Reviewed by ${reviewer?.name ?? 'unknown'}${fix.reviewedAt ? ` on ${day(fix.reviewedAt)}` : ''}.`,
				target.commitSha
					? `Target: ${target.name}, frozen at ${target.repoUrl}/tree/${target.commitSha}`
					: `Target: ${target.name}, an open source project at ${target.repoUrl}`,
				target.shipId && `Target review page: ${appUrl}/review/ships/${target.shipId}`,
				`Fork with the fixes: ${fix.forkUrl}`,
				`Live demo of the fork: ${fix.demoUrl}`,
				'Fix PRs to the target repo:',
				...prs.map((p) => `- ${p.url} (${p.status})`),
				target.shipId
					? "These hours are the raccoon's own time on the fork. The target's build hours are on the builder's own row, so nothing is counted twice."
					: "These hours are the raccoon's own time on the fork. The target isn't a Hideout ship, so it has no build hours here."
			]
				.filter(Boolean)
				.join('\n')
		),
		'Optional - Override Age Justification': ageNote(
			user.birthday,
			round.breakEndsAt,
			'break week ended'
		)
	};
}

function userWarnings(user: UnifiedInput['user'], workedUntil: Date) {
	const { lastName } = splitName(user);
	const a = user.address;
	return [
		!lastName && 'No last name.',
		!user.birthday && 'No birthday.',
		user.birthday &&
			ageOn(user.birthday, workedUntil) > 18 &&
			'They were over 18 when they did this.',
		(!a?.line1 || !a.city || !a.postcode || !a.country) && 'Address is missing or incomplete.',
		!user.githubLogin && 'No GitHub username.',
		!user.hackatimeUserId && 'No Hackatime ID.'
	];
}

const kept = (list: (string | false | null | undefined | 0)[]) =>
	list.filter((x): x is string => typeof x === 'string' && x.length > 0);

export function unifiedWarnings({ ship, qi, user }: UnifiedInput) {
	return kept([
		...userWarnings(user, ship.createdAt),
		!ship.demoUrl && 'No demo, so the Playable URL is just the repo.',
		!ship.screenshots.length && 'No screenshot.',
		!qi && 'Approved before the QI box, so the note to the maker stands in for the justification.',
		!qi?.features && 'No technical features.',
		(ship.approvedHours ?? 0) < ship.claimedHours &&
			!(qi ? qi.deflation : ship.reviewNote)?.trim() &&
			'Deflated with no reason.'
	]);
}

export function unifiedFixWarnings({ fix, qi, prs, user, round }: UnifiedFixInput) {
	return kept([
		...userWarnings(user, round.breakEndsAt),
		!fix.screenshotUrl && 'No screenshot.',
		!prs.length && 'No fix PRs left standing.',
		!qi &&
			'Approved before the QI box, so the note to the raccoon stands in for the justification.',
		fix.approvedHours < fix.claimedHours &&
			!(qi ? qi.deflation : fix.reviewNote)?.trim() &&
			'Deflated with no reason.'
	]);
}
