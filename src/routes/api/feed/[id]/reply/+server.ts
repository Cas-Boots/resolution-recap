import { json } from '@sveltejs/kit';
import * as v from 'valibot';
import { MAX_REPLY } from '$lib/feed';
import { addReply, addView, countReplies, getFeedEntry, removeReply } from '$lib/server/db';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { announceReply } from '$lib/server/push';
import { Id } from '$lib/server/schemas';

const MAX_PER_PERSON = 30;
const Reply = v.object({ text: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(MAX_REPLY)) });

export const POST = endpoint({ allow: ['participant'], body: Reply }, ({ params, body, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (countReplies(entry.id, locals.personId!) >= MAX_PER_PERSON) return problem(429, 'Too many replies');
	const id = addReply(entry.id, locals.personId!, body.text);
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	announceReply(entry.id, id);
	return json({ id }, { status: 201 });
});

/** People can take back their own words; the tracker can remove anything. */
export const DELETE = endpoint({ allow: ['tracker', 'participant'], body: v.object({ replyId: Id }) }, ({ params, body, locals }) => {
	const own = locals.role === 'participant' ? locals.personId! : undefined;
	return removeReply(Number(params.id), body.replyId, own) ? { success: true } : notFound();
});
