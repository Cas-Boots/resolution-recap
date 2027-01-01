import { logIn } from '#lib/server/auth.ts';
import { generatePersonPin, getActivePeople, getPersonIdsWithPin, getPersonPinFingerprint, isInviteToken } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { JoinSchema } from '#lib/server/schemas.ts';

/** Claim a person through the invite link. Someone who already has a PIN can't be claimed again. */
export const POST = endpoint({ allow: 'everyone', body: JoinSchema }, ({ body, locals, cookies }) => {
	const { token, personId } = body;
	if (!isInviteToken(token)) return problem(403, 'Invalid invite');
	const person = getActivePeople().find((p) => p.id === personId);
	if (!person) return problem(400, 'Unknown person');
	// Managers get a PIN from another manager: the link must not give more than taking part
	if (person.is_manager || getPersonIdsWithPin().includes(personId)) return problem(409, 'Already claimed');

	const pin = generatePersonPin(personId);
	logIn(cookies, locals.sessions, { person: personId, fingerprint: getPersonPinFingerprint(personId)! });
	return Response.json({ pin }, { status: 201 });
});
