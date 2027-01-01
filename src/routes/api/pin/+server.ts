import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPersonPinFingerprint, setPersonPin } from '$lib/server/db';
import { AUTH_COOKIE, authCookieOptions, checkAuthRateLimit, signParticipant } from '$lib/server/auth';
import { checkAuth } from '$lib/server/handlers';
import { isEasyPin } from '$lib/seasonRules';

// Participants choose their own PIN. The PIN alone decides who logs in, so it has to be unique.
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	const deny = checkAuth(locals, 'participant');
	if (deny) return deny;
	const personId = locals.personId!;

	const { newPin } = await request.json();
	if (typeof newPin !== 'string' || !/^\d{6}$/.test(newPin)) {
		return json({ error: 'PIN must be 6 digits' }, { status: 400 });
	}
	// A refused PIN may be someone else's, so trying many must not be possible
	if (!checkAuthRateLimit(`pin-change:${personId}`)) {
		return json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
	}
	if (isEasyPin(newPin) || !setPersonPin(personId, newPin)) {
		return json({ error: 'Choose another PIN' }, { status: 409 });
	}

	// The old PIN's sessions end; keep this device logged in
	cookies.set(AUTH_COOKIE, signParticipant(personId, getPersonPinFingerprint(personId)!), authCookieOptions());
	return json({ success: true });
};
