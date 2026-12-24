export type NoorEvent = {
	id: string;
	type: string;
	ship: { id: string };
	review?: {
		id: string;
		decision: 'approved' | 'changes' | 'rejected';
		automatic: boolean;
		reviewer: { display_name: string; slack_id: string | null } | null;
		time: { claimed_seconds: number; credited_seconds: number };
		outputs: Record<string, string>;
		fields: Record<string, unknown>;
	};
};

export type NoorShipInput = {
	appUrl: string;
	ship: {
		repoUrl: string;
		demoUrl: string | null;
		runSteps: string | null;
		commitSha: string;
		screenshots: string[];
		hackatimeProjects: string[];
		kairosProjects: string[];
		claimedHours: number;
		hoursFrom: Date | null;
		createdAt: Date;
	};
	project: { name: string; description: string; updateDescription: string | null };
	round: { number: number };
	maker: {
		id: number;
		name: string;
		firstName: string | null;
		lastName: string | null;
		slackId: string | null;
		githubLogin: string | null;
		verification: string;
	};
	kairosUser: string | null;
	quests: { id: number; title: string; description: string }[];
};

function shortName(m: NoorShipInput['maker']) {
	const first = m.firstName || m.name.split(' ')[0];
	return m.lastName ? `${first} ${m.lastName[0]}.` : first;
}

export function noorShip({
	appUrl,
	ship,
	project,
	round,
	maker,
	kairosUser,
	quests
}: NoorShipInput) {
	const shippedAt = ship.createdAt.toISOString();
	return {
		track: 'software',
		title: project.name,
		description: project.description,
		repo_url: ship.repoUrl,
		demo_url: ship.demoUrl,
		screenshots: ship.screenshots.map((src) => new URL(src, appUrl).href),
		shipped_at: shippedAt,
		makers: [
			{
				external_id: String(maker.id),
				display_name: shortName(maker),
				slack_id: maker.slackId,
				...(maker.githubLogin ? { github: maker.githubLogin } : {}),
				verified: maker.verification === 'verified'
			}
		],
		fields: {
			commit_sha: ship.commitSha,
			round: String(round.number),
			...(ship.runSteps ? { run_steps: ship.runSteps } : {}),
			...(project.updateDescription ? { update_description: project.updateDescription } : {}),
			...(quests.length
				? {
						quests: quests.map((q) => ({
							key: String(q.id),
							label: q.title,
							...(q.description ? { text: q.description } : {})
						}))
					}
				: {})
		},
		time: {
			claimed_seconds: Math.round(ship.claimedHours * 3600),
			...(ship.hoursFrom ? { window: { from: ship.hoursFrom.toISOString(), to: shippedAt } } : {}),
			sources: [
				...(ship.kairosProjects.length
					? [{ source: 'kairos', tracker_user: kairosUser, projects: ship.kairosProjects }]
					: []),
				{ source: 'hackatime', tracker_user: maker.slackId, projects: ship.hackatimeProjects }
			]
		}
	};
}

export type Heartbeat = {
	time: number;
	project: string | null;
	entity: string | null;
	type: string | null;
	category: string | null;
	editor: string | null;
	user_agent: string | null;
	lines: number | null;
	lineno: number | null;
	cursorpos: number | null;
	is_write: boolean | null;
	ai_session: string | null;
	human_line_changes: number | null;
};

export function noorBeat(h: Heartbeat) {
	return {
		at: new Date(h.time * 1000).toISOString(),
		project: h.project,
		file: h.type === 'file' ? h.entity : null,
		kind: h.category,
		editor: h.editor,
		agent: h.user_agent,
		lines: h.lines,
		line: h.lineno,
		column: h.cursorpos,
		write: h.is_write === true,
		session: h.ai_session,
		typed: h.human_line_changes
	};
}

const hoursOf = (seconds: number) => Math.round(seconds / 36) / 100;

export function noorReview(review: NonNullable<NoorEvent['review']>) {
	const { claimed_seconds: claimed, credited_seconds: credited } = review.time;
	const approved = review.decision === 'approved';
	const out = review.outputs;
	const quests: Record<number, 'approved' | 'rejected'> = {};
	for (const [key, value] of Object.entries(review.fields))
		if (key.startsWith('quest.'))
			quests[Number(key.slice(6))] = value === 'Approve' ? 'approved' : 'rejected';
	return {
		decision: review.decision,
		tier: approved ? Number(review.fields.tier) : null,
		approvedHours: approved ? hoursOf(credited) : null,
		note: out.note ?? '',
		qi: {
			features: out.features ?? '',
			deflation: credited < claimed ? (out.deflation ?? '') : '',
			notes: out.extra ?? ''
		},
		quests
	};
}
