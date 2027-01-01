import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addView, getFeedEntry } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';

/** Somebody looked at a photo. Only who posted it gets to know. */
export const POST: RequestHandler = ({ params, locals }) => {
	const deny = checkAuth(locals, 'participant');
	if (deny) return deny;
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return json({ error: 'Not found' }, { status: 404 });
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	return json({ success: true });
};
