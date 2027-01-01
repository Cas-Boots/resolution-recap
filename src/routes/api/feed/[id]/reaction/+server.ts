import * as v from 'valibot';
import { REACTIONS } from '$lib/feed';
import { addView, getFeedEntry, setReaction } from '$lib/server/db';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { announceReaction } from '$lib/server/push';

const Reaction = v.object({ emoji: v.nullable(v.picklist(REACTIONS)) });

/** One reaction per person; null takes it back. Only for participants: the tracker is not a person in the group. */
export const POST = endpoint({ allow: ['participant'], body: Reaction }, ({ params, body, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (entry.person_id === locals.personId) return problem(403, 'This is your own photo');
	addView(entry.id, locals.personId!);
	setReaction(entry.id, locals.personId!, body.emoji);
	if (body.emoji) announceReaction(entry.id, locals.personId!);
	return { success: true };
});
