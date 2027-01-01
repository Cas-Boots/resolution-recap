import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generatePersonPin, getActivePeople, getPersonIdsWithPin, getPersonPinFingerprint, isInviteToken } from '$lib/server/db';
import { logIn } from '$lib/server/auth';

// Claim a person through the invite link. Someone who already has a PIN can't be claimed again.
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	const { token, personId } = await request.json();
	if (!isInviteToken(token)) return json({ error: 'Invalid invite' }, { status: 403 });
	if (!getActivePeople().some((p) => p.id === personId)) return json({ error: 'Unknown person' }, { status: 400 });
	if (getPersonIdsWithPin().includes(personId)) return json({ error: 'Already claimed' }, { status: 409 });

	const pin = generatePersonPin(personId);
	logIn(cookies, locals.sessions, { role: 'participant', personId, pinFingerprint: getPersonPinFingerprint(personId)! });
	return json({ pin }, { status: 201 });
};
