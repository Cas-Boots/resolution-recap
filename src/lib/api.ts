import { resolve } from '$app/paths';

export interface Answer<Body> {
	ok: boolean;
	/** HTTP status, 0 without a connection */
	status: number;
	/** What the server sent back, null if that was nothing readable */
	body: Body | null;
}

interface Options {
	/** After how many milliseconds a bad connection counts as none */
	timeout?: number;
}

/** Calls an endpoint under /api. Never throws, so there is one place to handle everything that can go wrong. */
export async function callApi<Body = unknown>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', payload?: unknown, { timeout }: Options = {}): Promise<Answer<Body>> {
	try {
		const res = await fetch(`${resolve('')}api/${path}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: payload === undefined ? undefined : JSON.stringify(payload),
			signal: timeout ? AbortSignal.timeout(timeout) : undefined
		});
		return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
	} catch {
		return { ok: false, status: 0, body: null };
	}
}
