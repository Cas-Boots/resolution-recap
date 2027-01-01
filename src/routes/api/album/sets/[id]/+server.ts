import { endpoint, notFound } from '$lib/server/endpoint';
import { deletePhotoSet, getPhotoSet, mayEditSet, updatePhotoSet } from '$lib/server/photoSets';
import { PhotoSetSchema } from '$lib/server/schemas';

function findOwn(id: string, locals: App.Locals) {
	const set = getPhotoSet(Number(id));
	return set && mayEditSet(set, locals) ? set : undefined;
}

export const POST = endpoint({ allow: ['tracker', 'participant'], body: PhotoSetSchema }, ({ params, body, locals }) => {
	const set = findOwn(params.id, locals);
	if (!set) return notFound();
	updatePhotoSet(set.id, body.title, body.text, body.takenOn);
	return { id: set.id };
});

export const DELETE = endpoint({ allow: ['tracker', 'participant'] }, ({ params, locals }) => {
	const set = findOwn(params.id, locals);
	if (!set) return notFound();
	deletePhotoSet(set.id);
	return { success: true };
});
