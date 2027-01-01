import { invalidateAll } from '$app/navigation';
import { callApi } from '$lib/api';

export interface Result {
	/** HTTP status, 0 without a connection */
	status: number;
	/** The plays that were added */
	ids: number[];
}

/** Sends a change and refreshes the page. */
export async function send(change: object): Promise<Result> {
	const { ok, status, body } = await callApi<{ ids?: number[] }>('boardgames', 'POST', change, { timeout: 10_000 });
	// Not without a connection: refreshing then replaces the page, and what was filled in, with an error
	if (ok) await invalidateAll().catch(() => {});
	return { status, ids: body?.ids ?? [] };
}
