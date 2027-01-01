import { MAX_PHOTOS } from '#lib/feed.ts';
import { addEntryPhoto, getActiveSeason, getEntry, getEntryPhotos, getFeedEntry, removeEntryPhoto } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { removePhoto, withSavedPhotos } from '#lib/server/photos.ts';
import { PhotoSchema } from '#lib/server/schemas.ts';
import { sendPhoto } from '#lib/server/sendPhoto.ts';

// A manager may change every entry, others only their own.
function findOwn(id: string, locals: App.Locals) {
	const entry = getEntry(Number(id));
	return entry && (locals.isManager || entry.person_id === locals.personId) ? entry : undefined;
}
function findToChange(id: string, locals: App.Locals) {
	const entry = findOwn(id, locals);
	if (!entry || entry.deleted_at) return undefined;
	return locals.isManager || entry.season_id === getActiveSeason()?.id ? entry : undefined;
}

/** `?v=` is the start of the file name; without it you get the first photo. `&small` gives a small square, `&medium` one for the feed. */
export const GET = endpoint({ allow: ['person', 'manager'] }, ({ params, locals, request, url }) => {
	const entry = findOwn(params.id, locals) ?? getFeedEntry(Number(params.id));
	const names = entry ? getEntryPhotos(entry) : [];
	const version = url.searchParams.get('v');
	const name = version ? names.find((n) => n.startsWith(version)) : names[0];
	return name ? sendPhoto(name, request, url) : notFound();
});

/** Adds one more photo to an entry and returns what goes in `?v=`. */
export const POST = endpoint({ allow: ['person', 'manager'], body: PhotoSchema }, ({ params, locals, body }) => {
	const entry = findToChange(params.id, locals);
	if (!entry) return notFound();
	if (getEntryPhotos(entry).length >= MAX_PHOTOS) return problem(409, `At most ${MAX_PHOTOS} photos`);

	const photo = withSavedPhotos([body.photo], ([name]) => {
		addEntryPhoto(entry, name, locals.personId);
		return name.slice(0, 8);
	});
	return Response.json({ photo }, { status: 201 });
});

/** Takes the photo `?v=` off. The last one stays, because every entry has a photo. */
export const DELETE = endpoint({ allow: ['person', 'manager'] }, ({ params, locals, url }) => {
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
