import { json } from '@sveltejs/kit';
import { getPerson, setPersonPhoto } from '$lib/server/db';
import { endpoint, notFound } from '$lib/server/endpoint';
import { removePhoto, withSavedPhotos } from '$lib/server/photos';
import { PhotoSchema } from '$lib/server/schemas';
import { sendPhoto } from '$lib/server/sendPhoto';

// Everybody sees everybody's profile photo (in the feed), but only a manager can change somebody else's.
function findToChange(id: string, locals: App.Locals) {
	return locals.isManager || Number(id) === locals.personId ? getPerson(Number(id)) : undefined;
}

export const GET = endpoint({ allow: ['person', 'manager'] }, ({ params, request, url }) => {
	const person = getPerson(Number(params.id));
	if (!person?.photo) return notFound();

	// An old page may ask for the previous photo: the browser must not keep the new one under that URL
	const version = url.searchParams.get('v');
	if (version && !person.photo.startsWith(version)) url.searchParams.delete('v');
	return sendPhoto(person.photo, request, url);
});

export const POST = endpoint({ allow: ['person', 'manager'], body: PhotoSchema }, ({ params, locals, body }) => {
	const person = findToChange(params.id, locals);
	if (!person) return notFound();
	withSavedPhotos([body.photo], ([name]) => setPersonPhoto(person.id, name));
	if (person.photo) removePhoto(person.photo);
	return json({ success: true }, { status: 201 });
});

export const DELETE = endpoint({ allow: ['person', 'manager'] }, ({ params, locals }) => {
	const person = findToChange(params.id, locals);
	if (!person) return notFound();
	setPersonPhoto(person.id, null);
	if (person.photo) removePhoto(person.photo);
	return { success: true };
});
