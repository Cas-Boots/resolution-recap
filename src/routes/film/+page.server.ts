import type { PageServerLoad } from './$types';
import { requireLogin } from '$lib/server/auth';
import { filmSeason, getFilm } from '$lib/server/film';

export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const season = filmSeason(locals);
	return { film: season ? getFilm(season, locals) : null };
};
