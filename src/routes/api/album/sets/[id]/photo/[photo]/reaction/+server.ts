import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { findSetPhoto, setSetReaction } from '#lib/server/photoSets.ts';
import { announceSetReaction } from '#lib/server/push.ts';
import { ReactionSchema } from '#lib/server/schemas.ts';

/** One reaction per person for each photo of a set; null takes it back. `photo` is the start of its file name. */
export const POST = endpoint({ allow: ['person'], body: ReactionSchema }, ({ params, body, locals }) => {
	const photo = findSetPhoto(Number(params.id), params.photo);
	if (!photo) return notFound();
	if (photo.person_id === locals.personId) return problem(403, 'This is your own photo');
	setSetReaction(photo.id, locals.personId!, body.emoji);
	if (body.emoji) announceSetReaction(photo, locals.personId!);
	return { success: true };
});
