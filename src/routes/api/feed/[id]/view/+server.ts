import { addView, getFeedEntry } from '#lib/server/db/index.ts';
import { endpoint, notFound } from '#lib/server/endpoint.ts';

/** Somebody looked at a photo. Only who posted it gets to know. */
export const POST = endpoint({ allow: ['person'] }, ({ params, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	return { success: true };
});
