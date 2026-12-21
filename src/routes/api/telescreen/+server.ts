import { config } from '#lib/server/config.js';
import { refreshTelescreen } from '#lib/server/game/telescreen.js';
import { verifyWebhook } from '#lib/server/services/telescreen.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.text();
	const ok = verifyWebhook(
		config.telescreen.webhookSecret,
		request.headers.get('x-robert-timestamp'),
		request.headers.get('x-robert-signature'),
		body
	);
	if (!ok) return new Response('bad signature', { status: 401 });
	const event = JSON.parse(body) as { event: string; projectId?: string };
	if (event.projectId && (event.event === 'outcome.set' || event.event === 'outcome.cleared'))
		await refreshTelescreen(event.projectId);
	return new Response(null, { status: 204 });
};
