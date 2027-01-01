import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { MAX_SET_PHOTOS } from '$lib/feed';
import { checkAuth } from '$lib/server/handlers';
import { addSetPhoto, deleteSetPhoto, findSetPhoto, getPhotoSet, hasSetPhoto, isSetFull, mayEditSet } from '$lib/server/photoSets';
import { decodePhoto, removePhoto, savePhoto } from '$lib/server/photos';
import { announceSetPhoto } from '$lib/server/push';
import { SetPhotoSchema } from '$lib/server/schemas';
import { sendPhoto } from '$lib/server/sendPhoto';

export const GET: RequestHandler = async ({ params, locals, request, url }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const found = findSetPhoto(Number(params.id), url.searchParams.get('v') ?? '');
	return found ? sendPhoto(found.photo, request, url) : json({ error: 'Not found' }, { status: 404 });
};

/** Everybody can add photos, also to a set of somebody else. */
export const POST: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const parsed = v.safeParse(SetPhotoSchema, await request.json());
	const bytes = parsed.success ? decodePhoto(parsed.output.photo) : null;
	if (!parsed.success || !bytes) return json({ error: 'Photo must be a JPEG of at most 350 KB' }, { status: 400 });
	const set = getPhotoSet(Number(params.id));
	if (!set) return json({ error: 'Not found' }, { status: 404 });
	// Sent before, but the phone never got the answer
	if (hasSetPhoto(parsed.output.clientId)) return json({ success: true });
	if (isSetFull(set.id)) return json({ error: `At most ${MAX_SET_PHOTOS} photos` }, { status: 409 });

	const name = savePhoto(bytes);
	try {
		addSetPhoto(set.id, locals.personId ?? null, name, parsed.output.clientId);
	} catch (e) {
		removePhoto(name);
		throw e;
	}
	announceSetPhoto(set.id, locals.personId ?? null);
	return json({ success: true }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ params, locals, url }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const set = getPhotoSet(Number(params.id));
	const found = set && findSetPhoto(set.id, url.searchParams.get('v') ?? '');
	const own = found && locals.personId !== undefined && found.person_id === locals.personId;
	if (!set || !found || !(own || mayEditSet(set, locals))) return json({ error: 'Not found' }, { status: 404 });
	deleteSetPhoto(found);
	return json({ success: true });
};
