import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAllPeople, setPersonPhoto } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { decodePhoto, removePhoto, savePhoto } from '$lib/server/photos';
import { sendPhoto } from '$lib/server/sendPhoto';

// Everybody sees everybody's profile photo (in the feed), but a participant can only change their own.
function findPerson(id: string, locals: App.Locals) {
	if (locals.role === 'participant' && Number(id) !== locals.personId) return undefined;
	return getAllPeople().find((p) => p.id === Number(id));
}

export const GET: RequestHandler = async ({ params, locals, request, url }) => {
	const deny = checkAuth(locals, 'tracker', 'admin', 'participant');
	if (deny) return deny;

	const person = getAllPeople().find((p) => p.id === Number(params.id));
	if (!person?.photo) return json({ error: 'Not found' }, { status: 404 });

	// An old page may ask for the previous photo: the browser must not keep the new one under that URL
	const version = url.searchParams.get('v');
	if (version && !person.photo.startsWith(version)) url.searchParams.delete('v');
	return sendPhoto(person.photo, request, url);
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
