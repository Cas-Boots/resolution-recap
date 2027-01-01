import type { PageServerLoad } from './$types';
import { getActivePeople, getAlbum, getViewedSeason } from '#lib/server/db/index.ts';
import { getPhotoSets } from '#lib/server/photoSets.ts';
import { requireLogin } from '#lib/server/auth.ts';
import { toPosts } from '#lib/server/posts.ts';

// All photos of the year, for the whole group
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const season = getViewedSeason(locals);
	return {
		year: season?.year ?? null,
		personId: locals.personId ?? null,
		people: getActivePeople().map(({ name, emoji }) => ({ name, emoji })),
		sets: season ? getPhotoSets(season.id, locals) : [],
		posts: season ? toPosts(getAlbum(season.id, locals.isManager), locals) : []
	};
};
