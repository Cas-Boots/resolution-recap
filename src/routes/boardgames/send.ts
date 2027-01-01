import { base } from '$app/paths';
import { invalidateAll } from '$app/navigation';

/** Sends a change and refreshes the page. Gives the HTTP status, 0 without a connection. */
export async function send(body: object): Promise<number> {
	const res = await fetch(`${base}/api/boardgames`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	}).catch(() => null);
	if (res?.ok) await invalidateAll();
	return res?.status ?? 0;
}
