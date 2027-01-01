import type { PageServerLoad } from './$types';
import { getFeed, getGroupStreak } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { photoShape } from '$lib/server/photos';
import { toPosts } from '$lib/server/posts';

// Photos of the last days from everybody
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const rows = getFeed();
	// By the first 8 letters of the file name, like `photos`
	const shapes = Object.fromEntries(await Promise.all(rows.flatMap((row) => row.photos).map(async (name) => [name.slice(0, 8), await photoShape(name)] as const)));
	return {
		shapes,
		streak: getGroupStreak(),
		personId: locals.personId ?? null,
		posts: toPosts(rows, locals)
	};
};
