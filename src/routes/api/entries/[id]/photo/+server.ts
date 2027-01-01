import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { MAX_PHOTOS } from '$lib/feed';
import { addEntryPhoto, getActiveSeason, getEntry, getEntryPhotos, getFeedEntry, removeEntryPhoto } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { decodePhoto, removePhoto, savePhoto } from '$lib/server/photos';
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
export const GET: RequestHandler = async ({ params, locals, request, url }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const entry = findOwn(params.id, locals) ?? getFeedEntry(Number(params.id));
	const names = entry ? getEntryPhotos(entry) : [];
	const version = url.searchParams.get('v');
	const name = version ? names.find((n) => n.startsWith(version)) : names[0];
	if (!name) return json({ error: 'Not found' }, { status: 404 });

	return sendPhoto(name, request, url);
};

/** Adds one more photo to an entry. */
export const POST: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const { photo } = await request.json();
	const bytes = typeof photo === 'string' ? decodePhoto(photo) : null;
	if (!bytes) return json({ error: 'Photo must be a JPEG of at most 350 KB' }, { status: 400 });

	const entry = findToChange(params.id, locals);
	if (!entry) return json({ error: 'Not found' }, { status: 404 });
	if (getEntryPhotos(entry).length >= MAX_PHOTOS) return json({ error: `At most ${MAX_PHOTOS} photos` }, { status: 409 });

	const name = savePhoto(bytes);
	try {
		addEntryPhoto(entry, name, locals.personId);
	} catch (e) {
		removePhoto(name);
		throw e;
	}
	return json({ success: true }, { status: 201 });
};

/** Takes the photo `?v=` off. The last one stays, because every entry has a photo. */
export const DELETE: RequestHandler = async ({ params, locals, url }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const version = url.searchParams.get('v');
	const entry = findToChange(params.id, locals);
	const names = entry ? getEntryPhotos(entry) : [];
	const name = version?.length === 8 ? names.find((n) => n.startsWith(version)) : undefined;
	if (!entry || !name) return json({ error: 'Not found' }, { status: 404 });
	if (names.length === 1) return json({ error: 'An entry needs at least one photo' }, { status: 409 });
	removeEntryPhoto(entry, name, locals.personId);
	removePhoto(name);
	return json({ success: true });
};
