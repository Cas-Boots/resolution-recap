import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEntry, getFeedEntry, replaceEntryPhoto } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { decodePhoto, readPhoto, removePhoto, savePhoto } from '$lib/server/photos';
import { needsNewPhoto } from '$lib/seasonRules';

// The tracker sees every photo, a participant only their own. Admins don't, just like notes.
function findEntry(id: string, locals: App.Locals) {
	const entry = getEntry(Number(id));
	return entry && (locals.role === 'tracker' || entry.person_id === locals.personId) ? entry : undefined;
}

export const GET: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	// Other people's photos only while they are in the feed
	const entry = findEntry(params.id, locals) ?? getFeedEntry(Number(params.id));
	if (!entry?.photo) return json({ error: 'Not found' }, { status: 404 });

	// The browser may keep the photo, but asks every time whether it may still show it
	const headers = { 'Cache-Control': 'private, no-cache', ETag: `"${entry.photo}"` };
	if (request.headers.get('if-none-match')?.includes(headers.ETag)) return new Response(null, { status: 304, headers });

	const photo = readPhoto(entry.photo);
	if (!photo) return json({ error: 'Not found' }, { status: 404 });
	return new Response(new Uint8Array(photo), {
		headers: { ...headers, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' }
	});
};

// Add a missing photo or replace a rejected one. An approved photo stays as it is.
export const POST: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const entry = findEntry(params.id, locals);
	if (!entry || entry.deleted_at) return json({ error: 'Not found' }, { status: 404 });
	if (!needsNewPhoto(entry)) return json({ error: 'This entry does not need a new photo' }, { status: 409 });

	const { photo } = await request.json();
	const bytes = typeof photo === 'string' ? decodePhoto(photo) : null;
	if (!bytes) return json({ error: 'Photo must be a JPEG of at most 350 KB' }, { status: 400 });

	const name = savePhoto(bytes);
	try {
		replaceEntryPhoto(entry, name, locals.personId);
	} catch (e) {
		removePhoto(name);
		throw e;
	}
	if (entry.photo) removePhoto(entry.photo);
	return json({ success: true }, { status: 201 });
};
