import type { PageServerLoad } from './$types';
import { getFeed, getGroupStreak } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { toPosts } from '$lib/server/posts';

// Photos of the last days from everybody
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	return {
		streak: getGroupStreak(),
		personId: locals.personId ?? null,
		posts: toPosts(getFeed(), locals)
	};
};
