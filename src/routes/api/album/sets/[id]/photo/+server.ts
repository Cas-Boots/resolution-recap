import { MAX_SET_PHOTOS } from '#lib/feed.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { addSetPhoto, deleteSetPhoto, findSetPhoto, getPhotoSet, hasSetPhoto, isSetFull, mayEditSet } from '#lib/server/photoSets.ts';
import { withSavedPhotos } from '#lib/server/photos.ts';
import { announceSetPhoto } from '#lib/server/push.ts';
import { SetPhotoSchema } from '#lib/server/schemas.ts';
import { sendPhoto } from '#lib/server/sendPhoto.ts';

export const GET = endpoint({ allow: ['person', 'manager'] }, ({ params, request, url }) => {
	const found = findSetPhoto(Number(params.id), url.searchParams.get('v') ?? '');
	return found ? sendPhoto(found.photo, request, url) : notFound();
});

/** Everybody can add photos, also to a set of somebody else. */
export const POST = endpoint({ allow: ['person', 'manager'], body: SetPhotoSchema }, ({ params, locals, body }) => {
	const set = getPhotoSet(Number(params.id));
	if (!set) return notFound();
	// Sent before, but the phone never got the answer
	if (hasSetPhoto(body.clientId)) return { success: true };
	if (isSetFull(set.id)) return problem(409, `At most ${MAX_SET_PHOTOS} photos`);

	withSavedPhotos([body.photo], ([name]) => addSetPhoto(set.id, locals.personId ?? null, name, body.clientId));
	announceSetPhoto(set.id, locals.personId ?? null);
	return Response.json({ success: true }, { status: 201 });
});

export const DELETE = endpoint({ allow: ['person', 'manager'] }, ({ params, locals, url }) => {
	const set = getPhotoSet(Number(params.id));
	const found = set && findSetPhoto(set.id, url.searchParams.get('v') ?? '');
	const own = found && locals.personId !== undefined && found.person_id === locals.personId;
	if (!set || !found || !(own || mayEditSet(set, locals))) return notFound();
	deleteSetPhoto(found);
	return { success: true };
});
