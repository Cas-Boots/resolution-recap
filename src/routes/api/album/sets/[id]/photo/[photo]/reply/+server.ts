import { MAX_REPLIES_PER_PERSON } from '#lib/feed.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { addSetReply, findSetPhoto, getSetReplies, removeSetReply } from '#lib/server/photoSets.ts';
import { announceSetReply } from '#lib/server/push.ts';
import { ReplyDeleteSchema, ReplySchema } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['person'], body: ReplySchema }, ({ params, body, locals }) => {
	const photo = findSetPhoto(Number(params.id), params.photo);
	if (!photo) return notFound();
	if (getSetReplies(photo.id).filter((r) => r.person_id === locals.personId).length >= MAX_REPLIES_PER_PERSON) return problem(429, 'Too many replies');
	const id = addSetReply(photo.id, locals.personId!, body.text);
	announceSetReply(photo, id);
	return Response.json({ id }, { status: 201 });
});

/** People can take back their own words; a manager can remove anything. */
export const DELETE = endpoint({ allow: ['person', 'manager'], body: ReplyDeleteSchema }, ({ params, body, locals }) => {
	const photo = findSetPhoto(Number(params.id), params.photo);
	return photo && removeSetReply(photo.id, body.replyId, locals.isManager ? undefined : locals.personId) ? { success: true } : notFound();
});
