import { base } from '$app/paths';

export interface Result {
	ok: boolean;
	status: number;
	body: any;
}

/** Sends JSON and never throws: status 0 means there was no connection. */
export async function send(path: string, method: 'POST' | 'PUT' | 'DELETE', payload?: unknown): Promise<Result> {
	try {
		const res = await fetch(`${base}/api/${path}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: payload === undefined ? undefined : JSON.stringify(payload)
		});
		return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
	} catch {
		return { ok: false, status: 0, body: null };
	}
}
