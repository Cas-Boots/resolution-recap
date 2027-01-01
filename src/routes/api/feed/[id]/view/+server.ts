import { addView, getFeedEntry } from '$lib/server/db';
import { endpoint, notFound } from '$lib/server/endpoint';

/** Somebody looked at a photo. Only who posted it gets to know. */
export const POST = endpoint({ allow: ['participant'] }, ({ params, locals }) => {
	const entry = getFeedEntry(Number(params.id));
	if (!entry) return notFound();
	if (entry.person_id !== locals.personId) addView(entry.id, locals.personId!);
	return { success: true };
});
