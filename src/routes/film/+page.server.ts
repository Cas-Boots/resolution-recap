import type { PageServerLoad } from './$types';
import { requireRole } from '$lib/server/auth';
import { filmSeason, getFilm } from '$lib/server/film';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const season = filmSeason(locals);
	return { film: season ? getFilm(season, locals) : null };
};
