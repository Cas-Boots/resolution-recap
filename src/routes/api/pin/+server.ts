import * as v from 'valibot';
import { isEasyPin } from '#lib/seasonRules.ts';
import { checkAuthRateLimit, logIn } from '#lib/server/auth.ts';
import { getPersonPinFingerprint, setPersonPin } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';

const NewPin = v.object({ newPin: v.pipe(v.string(), v.regex(/^\d{6}$/, 'PIN must be 6 digits')) });

/** People choose their own PIN. The PIN alone decides who logs in, so it has to be unique. */
export const POST = endpoint({ allow: ['person'], body: NewPin }, ({ body, locals, cookies }) => {
	const personId = locals.personId!;
	// A refused PIN may be someone else's, so trying many must not be possible
	if (!checkAuthRateLimit(`pin-change:${personId}`)) return problem(429, 'Too many attempts. Try again later.');
	if (isEasyPin(body.newPin) || !setPersonPin(personId, body.newPin)) return problem(409, 'Choose another PIN');

	// The old PIN's sessions end; keep this device logged in
	logIn(cookies, locals.sessions, { person: personId, fingerprint: getPersonPinFingerprint(personId)! });
	return { success: true };
});
