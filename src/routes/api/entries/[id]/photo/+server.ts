import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEntry } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { readPhoto } from '$lib/server/photos';

// The tracker sees every photo, a participant only their own. Admins don't, just like notes.
export const GET: RequestHandler = async ({ params, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const entry = getEntry(Number(params.id));
	const allowed = entry && (locals.role === 'tracker' || entry.person_id === locals.personId);
	const photo = allowed && entry.photo ? readPhoto(entry.photo) : null;
	if (!photo) return json({ error: 'Not found' }, { status: 404 });

	return new Response(new Uint8Array(photo), {
		headers: {
			'Content-Type': 'image/jpeg',
			'X-Content-Type-Options': 'nosniff',
			'Cache-Control': 'private, no-store'
		}
	});
};
