import { json } from '@sveltejs/kit';
import { logIn } from '$lib/server/auth';
import { generatePersonPin, getActivePeople, getPersonIdsWithPin, getPersonPinFingerprint, isInviteToken } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { JoinSchema } from '$lib/server/schemas';

/** Claim a person through the invite link. Someone who already has a PIN can't be claimed again. */
export const POST = endpoint({ allow: 'everyone', body: JoinSchema }, ({ body, locals, cookies }) => {
	const { token, personId } = body;
	if (!isInviteToken(token)) return problem(403, 'Invalid invite');
	if (!getActivePeople().some((p) => p.id === personId)) return problem(400, 'Unknown person');
	if (getPersonIdsWithPin().includes(personId)) return problem(409, 'Already claimed');

	const pin = generatePersonPin(personId);
	logIn(cookies, locals.sessions, { role: 'participant', personId, pinFingerprint: getPersonPinFingerprint(personId)! });
	return json({ pin }, { status: 201 });
});
