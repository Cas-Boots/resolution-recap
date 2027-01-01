import { base } from '$app/paths';
import type { Role } from '$lib/seasonRules';

/** Another login of this device; `name` is set for a participant. */
export interface Login {
	role: Role;
	name: string | null;
}

const HOME: Record<Role, string> = { participant: '/log', tracker: '/?tracker', admin: '/admin' };

/** Logs in with another PIN, next to the logins this device has, and goes there. */
export async function addLogin(pin: string): Promise<'ok' | 'refused' | 'too-many' | 'failed'> {
	try {
		const res = await fetch(`${base}/api/auth`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ pin })
		});
		if (res.status === 429) return 'too-many';
		if (res.status === 401) return 'refused';
		if (!res.ok) return 'failed';
		const { role } = (await res.json()) as { role: Role };
		// A full load, so nothing of the other login stays on the page
		location.href = `${base}${HOME[role]}`;
		return 'ok';
	} catch {
		return 'failed';
	}
}
