import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { checkAuth, getSeasonOrError } from '$lib/server/handlers';
import { createPhotoSet } from '$lib/server/photoSets';
import { PhotoSetSchema } from '$lib/server/schemas';

/** Starts a set; its photos follow one by one. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const { season, error } = getSeasonOrError(locals);
	if (error) return error;
	const parsed = v.safeParse(PhotoSetSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input' }, { status: 400 });
	const { title, text, takenOn } = parsed.output;
	return json({ id: createPhotoSet(season.id, locals.personId ?? null, title, text, takenOn) }, { status: 201 });
};
