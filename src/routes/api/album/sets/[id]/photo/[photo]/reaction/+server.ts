import { endpoint, notFound } from '#lib/server/endpoint.ts';
import { findSetPhoto, setSetReaction } from '#lib/server/photoSets.ts';
import { announceSetReaction } from '#lib/server/push.ts';
import { ReactionSchema } from '#lib/server/schemas.ts';

/** One reaction per person for each photo of a set; null takes it back. `photo` is the start of its file name. */
export const POST = endpoint({ allow: ['person'], body: ReactionSchema }, ({ params, body, locals }) => {
	const photo = findSetPhoto(Number(params.id), params.photo);
	if (!photo) return notFound();
	setSetReaction(photo.id, locals.personId!, body.emoji);
	if (body.emoji) announceSetReaction(photo, locals.personId!);
	return { success: true };
});
