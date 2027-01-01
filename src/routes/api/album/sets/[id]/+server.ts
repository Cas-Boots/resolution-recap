import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { checkAuth } from '$lib/server/handlers';
import { deletePhotoSet, getPhotoSet, mayEditSet, updatePhotoSet } from '$lib/server/photoSets';
import { PhotoSetSchema } from '$lib/server/schemas';

function findOwn(id: string, locals: App.Locals) {
	const set = getPhotoSet(Number(id));
	return set && mayEditSet(set, locals) ? set : undefined;
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const set = findOwn(params.id, locals);
	if (!set) return json({ error: 'Not found' }, { status: 404 });
	const parsed = v.safeParse(PhotoSetSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input' }, { status: 400 });
	const { title, text, takenOn } = parsed.output;
	updatePhotoSet(set.id, title, text, takenOn);
	return json({ id: set.id });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const set = findOwn(params.id, locals);
	if (!set) return json({ error: 'Not found' }, { status: 404 });
	deletePhotoSet(set.id);
	return json({ success: true });
};
