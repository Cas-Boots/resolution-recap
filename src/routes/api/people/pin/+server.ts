import { generatePersonPin, getActivePeople, removePersonPin } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { PersonIdSchema } from '#lib/server/schemas.ts';

/** Gives a person their own login. The PIN is returned once and only stored hashed. */
export const POST = endpoint({ allow: ['manager'], body: PersonIdSchema }, ({ body }) => {
	if (!getActivePeople().some((p) => p.id === body.personId)) return problem(400, 'Unknown or inactive person');
	return Response.json({ pin: generatePersonPin(body.personId) }, { status: 201 });
});

export const DELETE = endpoint({ allow: ['manager'], body: PersonIdSchema }, ({ body }) => {
	removePersonPin(body.personId);
	return { success: true };
});
