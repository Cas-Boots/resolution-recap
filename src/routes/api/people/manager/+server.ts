import { AUTH_COOKIE, authCookieOptions, signSessions } from '$lib/server/auth';
import { getActivePeople, getPersonIdsWithPin, setManager } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { ManagerSchema } from '$lib/server/schemas';

/** Makes somebody a manager of the group, or not anymore. Only with their own PIN, as that is what they log in with. */
export const POST = endpoint({ allow: ['manager'], body: ManagerSchema }, ({ body, locals, cookies }) => {
	const { personId, isManager } = body;
	if (!getActivePeople().some((p) => p.id === personId)) return problem(400, 'Unknown or inactive person');
	if (isManager && !getPersonIdsWithPin().includes(personId)) return problem(409, 'This person has no PIN yet');
	setManager(personId, isManager);

	// From now on your own login is enough, so this device no longer needs the reserve PIN
	if (isManager && personId === locals.personId && locals.usesReserveKey) {
		cookies.set(AUTH_COOKIE, signSessions(locals.sessions.filter((s) => 'person' in s)), authCookieOptions());
	}
	return { success: true };
});
