import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validatePin, findPersonByPin, getPersonPinFingerprint, getRolePinFingerprint } from '$lib/server/db';
import {
	logIn,
	checkAuthRateLimit,
	resetAuthRateLimit,
	AUTH_COOKIE,
	authCookieOptions
} from '$lib/server/auth';

export const POST: RequestHandler = async ({ request, locals, cookies, getClientAddress }) => {
	const ip = getClientAddress();

	if (!checkAuthRateLimit(ip)) {
		return json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
	}

	const { pin } = await request.json();
	if (typeof pin !== 'string' || !pin) return json({ error: 'Invalid PIN' }, { status: 401 });
	const role = validatePin(pin);

	if (role) {
		resetAuthRateLimit(ip);
		logIn(cookies, locals.sessions, { role, pinFingerprint: getRolePinFingerprint(role)! });
		return json({ role });
	}

	const person = findPersonByPin(pin);
	const fingerprint = person && getPersonPinFingerprint(person.id);
	if (person && fingerprint) {
		resetAuthRateLimit(ip);
		logIn(cookies, locals.sessions, { role: 'participant', personId: person.id, pinFingerprint: fingerprint });
		return json({ role: 'participant' });
	}

	return json({ error: 'Invalid PIN' }, { status: 401 });
};

// Switch to another login of this device
export const PUT: RequestHandler = async ({ request, locals, cookies }) => {
	const { role } = await request.json();
	const session = locals.sessions.find((s) => s.role === role);
	if (!session) return json({ error: 'Not logged in with this role' }, { status: 403 });
	logIn(cookies, locals.sessions, session);
	return json({ role });
};

// Logs out completely, also from the other logins
export const DELETE: RequestHandler = async ({ cookies }) => {
	const { maxAge: _maxAge, ...options } = authCookieOptions();
	cookies.delete(AUTH_COOKIE, options);
	return json({ success: true });
};
