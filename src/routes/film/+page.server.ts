import type { PageServerLoad } from './$types';
import { requireLogin } from '#lib/server/auth.ts';
import { filmSeason, getFilm } from '#lib/server/film.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const season = filmSeason(locals);
	return { film: season ? getFilm(season, locals) : null };
};
