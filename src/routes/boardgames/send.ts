import { base } from '$app/paths';
import { invalidateAll } from '$app/navigation';

export interface Result {
	/** HTTP status, 0 without a connection */
	status: number;
	/** The plays that were added */
	ids: number[];
}

/** Sends a change and refreshes the page. */
export async function send(body: object): Promise<Result> {
	const res = await fetch(`${base}/api/boardgames`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(10_000) // a bad connection counts as none
	}).catch(() => null);
	const ids = res?.ok ? ((await res.json().catch(() => ({}))).ids ?? []) : [];
	// Not without a connection: refreshing then replaces the page, and what was filled in, with an error
	if (res?.ok) await invalidateAll().catch(() => {});
	return { status: res?.status ?? 0, ids };
}
