import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generatePersonPin, getActivePeople, removePersonPin } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';

// Give a person their own login. The PIN is returned once and only stored hashed.
export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;

	const { personId } = await request.json();
	if (!getActivePeople().some((p) => p.id === personId)) {
		return json({ error: 'Unknown or inactive person' }, { status: 400 });
	}
	return json({ pin: generatePersonPin(personId) }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;

	const { personId } = await request.json();
	if (!Number.isInteger(personId)) return json({ error: 'Invalid personId' }, { status: 400 });
	removePersonPin(personId);
	return json({ success: true });
};
