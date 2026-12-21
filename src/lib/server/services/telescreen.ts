import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import type { Submission, TelescreenProject } from '../../game/telescreen.js';

export function enabled() {
	return Boolean(config.telescreen.apiKey);
}

async function call<T>(method: string, path: string, body?: unknown, timeout = 15_000) {
	const res = await fetch(`${config.telescreen.baseUrl}/api/v1/ysws${path}`, {
		method,
		headers: {
			authorization: `Bearer ${config.telescreen.apiKey}`,
			'content-type': 'application/json',
			'robert-version': '2026-12-29'
		},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(timeout)
	});
	if (!res.ok)
		throw new Error(
			`Telescreen ${method} ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`
		);
	return (await res.json()) as T;
}

export const submit = (body: Submission) => call<{ id: string }>('POST', '/projects', body);

export async function project(id: string) {
	const res = await call<{ project: TelescreenProject }>(
		'GET',
		`/projects/${encodeURIComponent(id)}`,
		undefined,
		8_000
	);
	return res.project;
}

export async function allProjects() {
	const out: TelescreenProject[] = [];
	for (let offset = 0; ; offset += 100) {
		const page = await call<{ total: number; projects: TelescreenProject[] }>(
			'GET',
			`/projects?limit=100&offset=${offset}`
		);
		out.push(...page.projects);
		if (!page.projects.length || out.length >= page.total) return out;
	}
}

export function verifyWebhook(
	secret: string,
	timestamp: string | null,
	signature: string | null,
	body: string,
	nowSeconds = Date.now() / 1000
) {
	if (!secret || !timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false;
	const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
	const a = Buffer.from(expected);
	const b = Buffer.from(signature);
	return a.length === b.length && timingSafeEqual(a, b);
}
