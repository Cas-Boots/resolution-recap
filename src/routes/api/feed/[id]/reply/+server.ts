import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { MAX_REPLY } from '$lib/feed';
import { addReply, addView, countReplies, getFeedEntry, removeReply } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { announceReply } from '$lib/server/push';

const MAX_PER_PERSON = 30;

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const deny = checkAuth(locals, 'participant');
	if (deny) return deny;

	const body = await request.json();
	const text = typeof body?.text === 'string' ? body.text.trim() : '';
	if (!text || text.length > MAX_REPLY) return json({ error: 'Invalid reply' }, { status: 400 });
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return json({ error: 'Not found' }, { status: 404 });
	if (countReplies(entry.id, locals.personId!) >= MAX_PER_PERSON) return json({ error: 'Too many replies' }, { status: 429 });
	const id = addReply(entry.id, locals.personId!, text);
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	announceReply(entry.id, id);
	return json({ id }, { status: 201 });
};

/** People can take back their own words; the tracker can remove anything. */
export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const { replyId } = await request.json();
	const removed = Number.isInteger(replyId) && removeReply(Number(params.id), replyId, locals.role === 'participant' ? locals.personId! : undefined);
	return removed ? json({ success: true }) : json({ error: 'Not found' }, { status: 404 });
};
