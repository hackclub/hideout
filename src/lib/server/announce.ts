import { config } from './config.js';
import { slackEscape } from './notify.js';
import { sendDm } from './services/slack.js';
import { day } from '../game/labels.js';

type Who = { slackId: string | null };

function post(text: string, blocks?: object[]) {
	const channel = config.slack.announceChannel;
	if (!channel) return;
	sendDm(channel, text, blocks)
		// Slack refuses the whole message when it can't load the image.
		.then((state) => (state === 'failed' && blocks ? sendDm(channel, text) : state))
		.catch((e) => console.error('[slack] announce failed', e));
}

export function announceGoal(
	user: Who,
	project: string,
	goal: { hours: number; stake: number; deadline: Date }
) {
	if (!user.slackId) return;
	const by = day(new Date(goal.deadline.getTime() - 1));
	post(
		`<@${user.slackId}> staked _${goal.stake} acorns_! They need to track ${goal.hours}+ hours on _${slackEscape(project)}_ and ship it by _${by}_, or else they'll lose their acorns :eyes_shaking:`
	);
}

export function announceShip(
	user: Who,
	project: { name: string; description: string; demoUrl: string; screenshots: string[] },
	ship: { repoUrl: string; claimedHours: number }
) {
	if (!user.slackId) return;
	const hours = Math.round(ship.claimedHours * 10) / 10;
	const about = project.description.replace(/\s+/g, ' ').trim();
	const short = about.length > 300 ? `${about.slice(0, 300).trimEnd()}…` : about;
	const text = [
		`:yay: <@${user.slackId}> just shipped _${slackEscape(project.name)}_ for review after ${hours} ${hours === 1 ? 'hour' : 'hours'}! Go see what they built.`,
		`> ${slackEscape(short)}`,
		`<${slackLink(project.demoUrl)}|Try it> · <${slackLink(ship.repoUrl)}|See the code>`
	].join('\n');
	post(text, [
		{ type: 'section', text: { type: 'mrkdwn', text, verbatim: true } },
		{
			type: 'image',
			image_url: `${config.appUrl}${project.screenshots[0]}`,
			alt_text: `Screenshot of ${project.name}`
		}
	]);
}

const slackLink = (url: string) => slackEscape(url).replace(/\|/g, '%7C');
