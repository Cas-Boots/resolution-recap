import { base } from '$app/paths';
import type { Role } from '$lib/seasonRules';

/** Another login of this device; `name` is set for a participant. */
export interface Login {
	role: Role;
	name: string | null;
}

const HOME: Record<Role, string> = { participant: '/log', tracker: '/', admin: '/admin' };

async function change(method: 'POST' | 'PUT', payload: unknown, href?: string): Promise<'ok' | 'refused' | 'too-many' | 'failed'> {
	try {
		const res = await fetch(`${base}/api/auth`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		if (res.status === 429) return 'too-many';
		if (res.status === 401 || res.status === 403) return 'refused';
		if (!res.ok) return 'failed';
		const { role } = (await res.json()) as { role: Role };
		// A full load, so nothing of the other login stays on the page
		location.href = href ?? `${base}${HOME[role]}`;
		return 'ok';
	} catch {
		return 'failed';
	}
}

/** Logs in with another PIN, next to the logins this device has, and goes there. */
export const addLogin = (pin: string) => change('POST', { pin });

/** Switches to another login of this device and opens one of its pages. */
export const switchLogin = (role: Role, href: string) => change('PUT', { role }, href);
