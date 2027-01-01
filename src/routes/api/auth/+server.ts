import * as v from 'valibot';
import { AUTH_COOKIE, authCookieOptions, checkAuthRateLimit, logIn, resetAuthRateLimit, type Session } from '#lib/server/auth.ts';
import { findPersonByPin, findReserveKey, getPersonPinFingerprint, getReserveKeyFingerprint } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';

/** The PIN alone tells who somebody is. */
function findLogin(pin: string): Session | undefined {
	const key = findReserveKey(pin);
	if (key) return { key, fingerprint: getReserveKeyFingerprint(key)! };
	const person = findPersonByPin(pin);
	const fingerprint = person && getPersonPinFingerprint(person.id);
	return fingerprint ? { person: person.id, fingerprint } : undefined;
}

export const POST = endpoint({ allow: 'everyone', body: v.object({ pin: v.string() }) }, ({ body, locals, cookies, getClientAddress }) => {
	const ip = getClientAddress();
	if (!checkAuthRateLimit(ip)) return problem(429, 'Too many attempts. Try again later.');
	const session = findLogin(body.pin);
	if (!session) return problem(401, 'Invalid PIN');
	resetAuthRateLimit(ip);
	logIn(cookies, locals.sessions, session);
	return { success: true };
});

/** Logs out completely, also from the reserve PIN. */
export const DELETE = endpoint({ allow: 'everyone' }, ({ cookies }) => {
	const { maxAge: _maxAge, ...options } = authCookieOptions();
	cookies.delete(AUTH_COOKIE, options);
	return { success: true };
});
