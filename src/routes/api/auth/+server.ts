import * as v from 'valibot';
import { AUTH_COOKIE, authCookieOptions, checkAuthRateLimit, logIn, resetAuthRateLimit } from '$lib/server/auth';
import { findPersonByPin, getPersonPinFingerprint, getRolePinFingerprint, validatePin } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';

export const POST = endpoint({ allow: 'everyone', body: v.object({ pin: v.string() }) }, ({ body, locals, cookies, getClientAddress }) => {
	const ip = getClientAddress();
	if (!checkAuthRateLimit(ip)) return problem(429, 'Too many attempts. Try again later.');

	const role = validatePin(body.pin);
	if (role) {
		resetAuthRateLimit(ip);
		logIn(cookies, locals.sessions, { role, pinFingerprint: getRolePinFingerprint(role)! });
		return { role };
	}

	const person = findPersonByPin(body.pin);
	const fingerprint = person && getPersonPinFingerprint(person.id);
	if (person && fingerprint) {
		resetAuthRateLimit(ip);
		logIn(cookies, locals.sessions, { role: 'participant', personId: person.id, pinFingerprint: fingerprint });
		return { role: 'participant' };
	}

	return problem(401, 'Invalid PIN');
});

/** Switch to another login of this device. */
export const PUT = endpoint({ allow: 'everyone', body: v.object({ role: v.string() }) }, ({ body, locals, cookies }) => {
	const session = locals.sessions.find((s) => s.role === body.role);
	if (!session) return problem(403, 'Not logged in with this role');
	logIn(cookies, locals.sessions, session);
	return { role: session.role };
});

/** Logs out completely, also from the other logins. */
export const DELETE = endpoint({ allow: 'everyone' }, ({ cookies }) => {
	const { maxAge: _maxAge, ...options } = authCookieOptions();
	cookies.delete(AUTH_COOKIE, options);
	return { success: true };
});
