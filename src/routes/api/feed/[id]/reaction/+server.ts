import { addView, getFeedEntry, setReaction } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { announceReaction } from '#lib/server/push.ts';
import { ReactionSchema } from '#lib/server/schemas.ts';

/** One reaction per person; null takes it back. Only for participants: the reserve PIN is not a person in the group. */
export const POST = endpoint({ allow: ['person'], body: ReactionSchema }, ({ params, body, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (entry.person_id === locals.personId) return problem(403, 'This is your own photo');
	addView(entry.id, locals.personId!);
	setReaction(entry.id, locals.personId!, body.emoji);
	if (body.emoji) announceReaction(entry.id, locals.personId!);
	return { success: true };
});
