import type { PageServerLoad } from './$types';
import { getEarnedByEntry } from '#lib/server/achievements.ts';
import { getFeed, getGroupStreak, getSeasonById } from '#lib/server/db/index.ts';
import { requireLogin } from '#lib/server/auth.ts';
import { photoShape } from '#lib/server/photos.ts';
import { toPosts } from '#lib/server/posts.ts';

// Photos of the last days from everybody
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const rows = getFeed();
	// By the first 8 letters of the file name, like `photos`
	const shapes = Object.fromEntries(await Promise.all(rows.flatMap((row) => row.photos).map(async (name) => [name.slice(0, 8), await photoShape(name)] as const)));
	const seasons = [...new Set(rows.map((row) => row.season_id))].flatMap((id) => getSeasonById(id) ?? []);
	const earned = getEarnedByEntry(seasons);
	return {
		shapes,
		/** The achievements each photo earned */
		earned: Object.fromEntries(rows.flatMap(({ id }) => (earned[id] ? [[id, earned[id]] as const] : []))),
		streak: getGroupStreak(),
		personId: locals.personId ?? null,
		posts: toPosts(rows, locals)
	};
};
