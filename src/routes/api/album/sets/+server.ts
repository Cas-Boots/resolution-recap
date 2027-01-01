import { json } from '@sveltejs/kit';
import { endpoint } from '$lib/server/endpoint';
import { createPhotoSet } from '$lib/server/photoSets';
import { PhotoSetSchema } from '$lib/server/schemas';

/** Starts a set; its photos follow one by one. */
export const POST = endpoint({ allow: ['tracker', 'participant'], body: PhotoSetSchema, season: true }, ({ body, locals, season }) =>
	json({ id: createPhotoSet(season.id, locals.personId ?? null, body.title, body.text, body.takenOn) }, { status: 201 })
);
