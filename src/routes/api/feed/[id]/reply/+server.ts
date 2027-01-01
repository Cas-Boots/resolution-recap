import { MAX_REPLIES_PER_PERSON } from '#lib/feed.ts';
import { addReply, addView, countReplies, getFeedEntry, removeReply } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { announceReply } from '#lib/server/push.ts';
import { ReplyDeleteSchema, ReplySchema } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['person'], body: ReplySchema }, ({ params, body, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (countReplies(entry.id, locals.personId!) >= MAX_REPLIES_PER_PERSON) return problem(429, 'Too many replies');
	const id = addReply(entry.id, locals.personId!, body.text);
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	announceReply(entry.id, id);
	return Response.json({ id }, { status: 201 });
});

/** People can take back their own words; a manager can remove anything. */
export const DELETE = endpoint({ allow: ['person', 'manager'], body: ReplyDeleteSchema }, ({ params, body, locals }) => {
	const own = locals.isManager ? undefined : locals.personId;
	return removeReply(Number(params.id), body.replyId, own) ? { success: true } : notFound();
});
