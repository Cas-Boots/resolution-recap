import { endpoint } from '#lib/server/endpoint.ts';
import { createPhotoSet } from '#lib/server/photoSets.ts';
import { PhotoSetSchema } from '#lib/server/schemas.ts';

/** Starts a set; its photos follow one by one. */
export const POST = endpoint({ allow: ['person', 'manager'], body: PhotoSetSchema, season: true }, ({ body, locals, season }) =>
	Response.json({ id: createPhotoSet(season.id, locals.personId ?? null, body.title, body.text, body.takenOn) }, { status: 201 })
);
