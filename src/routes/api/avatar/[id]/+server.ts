import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAllPeople, setPersonPhoto } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { decodePhoto, readPhoto, removePhoto, savePhoto } from '$lib/server/photos';

// A participant can only reach their own profile photo, the tracker everyone's.
function findPerson(id: string, locals: App.Locals) {
	if (locals.role === 'participant' && Number(id) !== locals.personId) return undefined;
	return getAllPeople().find((p) => p.id === Number(id));
}

export const GET: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'admin', 'participant');
	if (deny) return deny;

	const person = findPerson(params.id, locals);
	if (!person?.photo) return json({ error: 'Not found' }, { status: 404 });

	const headers = { 'Cache-Control': 'private, no-cache', ETag: `"${person.photo}"` };
	if (request.headers.get('if-none-match')?.includes(headers.ETag)) return new Response(null, { status: 304, headers });
	const photo = readPhoto(person.photo);
	if (!photo) return json({ error: 'Not found' }, { status: 404 });
	return new Response(new Uint8Array(photo), {
		headers: { ...headers, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' }
	});
};

export const POST: RequestHandler = async ({ params, locals, request }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const person = findPerson(params.id, locals);
	if (!person) return json({ error: 'Not found' }, { status: 404 });

	const { photo } = await request.json();
	const bytes = typeof photo === 'string' ? decodePhoto(photo) : null;
	if (!bytes) return json({ error: 'Photo must be a JPEG of at most 350 KB' }, { status: 400 });

	setPersonPhoto(person.id, savePhoto(bytes));
	if (person.photo) removePhoto(person.photo);
	return json({ success: true }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const person = findPerson(params.id, locals);
	if (!person) return json({ error: 'Not found' }, { status: 404 });

	setPersonPhoto(person.id, null);
	if (person.photo) removePhoto(person.photo);
	return json({ success: true });
};
