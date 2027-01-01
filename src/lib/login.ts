import { resolve } from '$app/paths';
import { callApi } from '#lib/api.ts';
import { disablePush } from '#lib/push.ts';
import { L } from '#lib/stores/locale.svelte.ts';

/** Logs in with a PIN, next to the login this device may have. Gives back what went wrong, if anything. */
export async function login(pin: string): Promise<string | null> {
	const { ok, status } = await callApi('auth', 'POST', { pin });
	if (ok) return null;
	if (status === 429) return L('Te vaak geprobeerd. Wacht 15 minuten en probeer het opnieuw.', 'Too many attempts. Wait 15 minutes and try again.');
	if (status === 401) return L('Deze PIN klopt niet. Kijk hem na en probeer het opnieuw.', 'This PIN is wrong. Check it and try again.');
	return L('Geen verbinding. Controleer je internet en probeer het opnieuw.', 'No connection. Check your internet and try again.');
}

/** Logs this device out. False when that failed. */
export async function logout(): Promise<boolean> {
	await disablePush().catch(() => {});
	const { ok } = await callApi('auth', 'DELETE');
	// A full load, so nothing of this login stays on the page
	if (ok) location.href = resolve('');
	return ok;
}
