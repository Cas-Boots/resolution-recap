import { json } from '@sveltejs/kit';
import { MAX_SET_PHOTOS } from '$lib/feed';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { addSetPhoto, deleteSetPhoto, findSetPhoto, getPhotoSet, hasSetPhoto, isSetFull, mayEditSet } from '$lib/server/photoSets';
import { withSavedPhotos } from '$lib/server/photos';
import { announceSetPhoto } from '$lib/server/push';
import { SetPhotoSchema } from '$lib/server/schemas';
import { sendPhoto } from '$lib/server/sendPhoto';

export const GET = endpoint({ allow: ['tracker', 'participant'] }, ({ params, request, url }) => {
	const found = findSetPhoto(Number(params.id), url.searchParams.get('v') ?? '');
	return found ? sendPhoto(found.photo, request, url) : notFound();
});

/** Everybody can add photos, also to a set of somebody else. */
export const POST = endpoint({ allow: ['tracker', 'participant'], body: SetPhotoSchema }, ({ params, locals, body }) => {
	const set = getPhotoSet(Number(params.id));
	if (!set) return notFound();
	// Sent before, but the phone never got the answer
	if (hasSetPhoto(body.clientId)) return { success: true };
	if (isSetFull(set.id)) return problem(409, `At most ${MAX_SET_PHOTOS} photos`);

	withSavedPhotos([body.photo], ([name]) => addSetPhoto(set.id, locals.personId ?? null, name, body.clientId));
	announceSetPhoto(set.id, locals.personId ?? null);
	return json({ success: true }, { status: 201 });
});

export const DELETE = endpoint({ allow: ['tracker', 'participant'] }, ({ params, locals, url }) => {
	const set = getPhotoSet(Number(params.id));
	const found = set && findSetPhoto(set.id, url.searchParams.get('v') ?? '');
	const own = found && locals.personId !== undefined && found.person_id === locals.personId;
	if (!set || !found || !(own || mayEditSet(set, locals))) return notFound();
	deleteSetPhoto(found);
	return { success: true };
});
