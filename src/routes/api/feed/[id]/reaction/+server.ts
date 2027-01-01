import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { REACTIONS } from '$lib/feed';
import { addView, getFeedEntry, setReaction } from '$lib/server/db';
import { announceReaction } from '$lib/server/push';
import { checkAuth } from '$lib/server/handlers';

/** One reaction per person; null takes it back. Only for participants: the tracker is not a person in the group. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const deny = checkAuth(locals, 'participant');
	if (deny) return deny;

	const { emoji } = await request.json();
	if (emoji !== null && !REACTIONS.includes(emoji)) return json({ error: 'Invalid reaction' }, { status: 400 });
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return json({ error: 'Not found' }, { status: 404 });
	if (entry.person_id === locals.personId) return json({ error: 'This is your own photo' }, { status: 403 });
	addView(entry.id, locals.personId!);
	setReaction(entry.id, locals.personId!, emoji);
	if (emoji) announceReaction(entry.id, locals.personId!);
	return json({ success: true });
};
