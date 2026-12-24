import { config } from '../config.js';
import type { NoorEvent, noorBeat, noorShip } from '../../game/noor.js';

// A test key gets test decisions, and those must never pay a real player.
export function enabled() {
	const key = config.noor.apiKey;
	return key.startsWith('noor_live_') || (Boolean(key) && process.env.NODE_ENV !== 'production');
}

async function call(method: string, path: string, body?: unknown) {
	const res = await fetch(`${config.noor.baseUrl}/api/v1${path}`, {
		method,
		headers: {
			authorization: `Bearer ${config.noor.apiKey}`,
			'content-type': 'application/json'
		},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(15_000)
	});
	return { status: res.status, text: await res.text() };
}

function failed(what: string, res: { status: number; text: string }) {
	return new Error(`Noor ${what} ${res.status}: ${res.text.slice(0, 400)}`);
}

export async function putShip(projectId: number, body: ReturnType<typeof noorShip>) {
	const path = `/projects/${projectId}/ship`;
	let res = await call('PUT', path, body);
	if (res.status === 409) {
		await withdraw(projectId);
		res = await call('PUT', path, body);
	}
	if (res.status !== 200 && res.status !== 201) throw failed('ship', res);
	return (JSON.parse(res.text) as { ship: { id: string } }).ship.id;
}

export async function addHeartbeats(
	projectId: number,
	heartbeats: { rows: ReturnType<typeof noorBeat>[] } | { unavailable: true }
) {
	const res = await call('POST', `/projects/${projectId}/ship/evidence`, {
		heartbeats: { source: 'hackatime', ...heartbeats }
	});
	if (res.status !== 202 && res.status !== 409) throw failed('heartbeats', res);
}

export async function withdraw(projectId: number) {
	const res = await call('DELETE', `/projects/${projectId}/ship`);
	if (![200, 404, 409].includes(res.status)) throw failed('withdraw', res);
}

export async function events(after: string | null) {
	const res = await call('GET', `/events?limit=100${after ? `&after=${after}` : ''}`);
	if (res.status !== 200) throw failed('events', res);
	return JSON.parse(res.text) as { events: NoorEvent[]; more: boolean };
}

export function shipUrl(noorId: string) {
	return `${config.noor.baseUrl}/p/hideout/ships/${noorId}`;
}
