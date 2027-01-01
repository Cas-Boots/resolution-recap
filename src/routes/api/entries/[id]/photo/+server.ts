import { json } from '@sveltejs/kit';
import { MAX_PHOTOS } from '$lib/feed';
import { addEntryPhoto, getActiveSeason, getEntry, getEntryPhotos, getFeedEntry, removeEntryPhoto } from '$lib/server/db';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { removePhoto, withSavedPhotos } from '$lib/server/photos';
import { PhotoSchema } from '$lib/server/schemas';
import { sendPhoto } from '$lib/server/sendPhoto';

// The tracker may change every entry, a participant only their own. Admins don't see photos, just like notes.
function findOwn(id: string, locals: App.Locals) {
	const entry = getEntry(Number(id));
	return entry && (locals.role === 'tracker' || entry.person_id === locals.personId) ? entry : undefined;
}
function findToChange(id: string, locals: App.Locals) {
	const entry = findOwn(id, locals);
	if (!entry || entry.deleted_at) return undefined;
	return locals.role === 'tracker' || entry.season_id === getActiveSeason()?.id ? entry : undefined;
}

/** `?v=` is the start of the file name; without it you get the first photo. `&small` gives a small square, `&medium` one for the feed. */
export const GET = endpoint({ allow: ['tracker', 'participant'] }, ({ params, locals, request, url }) => {
	const entry = findOwn(params.id, locals) ?? getFeedEntry(Number(params.id));
	const names = entry ? getEntryPhotos(entry) : [];
	const version = url.searchParams.get('v');
	const name = version ? names.find((n) => n.startsWith(version)) : names[0];
	return name ? sendPhoto(name, request, url) : notFound();
});

/** Adds one more photo to an entry. */
export const POST = endpoint({ allow: ['tracker', 'participant'], body: PhotoSchema }, ({ params, locals, body }) => {
	const entry = findToChange(params.id, locals);
	if (!entry) return notFound();
	if (getEntryPhotos(entry).length >= MAX_PHOTOS) return problem(409, `At most ${MAX_PHOTOS} photos`);

	withSavedPhotos([body.photo], ([name]) => addEntryPhoto(entry, name, locals.personId));
	return json({ success: true }, { status: 201 });
});

/** Takes the photo `?v=` off. The last one stays, because every entry has a photo. */
export const DELETE = endpoint({ allow: ['tracker', 'participant'] }, ({ params, locals, url }) => {
	const version = url.searchParams.get('v');
	const entry = findToChange(params.id, locals);
	const names = entry ? getEntryPhotos(entry) : [];
	const name = version?.length === 8 ? names.find((n) => n.startsWith(version)) : undefined;
	if (!entry || !name) return notFound();
	if (names.length === 1) return problem(409, 'An entry needs at least one photo');
	removeEntryPhoto(entry, name, locals.personId);
	removePhoto(name);
	return { success: true };
});
