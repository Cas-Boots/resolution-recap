import type { PageServerLoad } from './$types';
import { getActivePeople, getAlbum, getViewedSeason } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { toPosts } from '$lib/server/posts';

// All photos of the year, for the whole group
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const season = getViewedSeason(locals);
	return {
		year: season?.year ?? null,
		personId: locals.personId ?? null,
		people: getActivePeople().map(({ name, emoji }) => ({ name, emoji })),
		posts: season ? toPosts(getAlbum(season.id, locals.role === 'tracker'), locals) : []
	};
};
