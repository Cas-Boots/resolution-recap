import type { PageServerLoad } from './$types';
import { requireRole } from '$lib/server/auth';
import { getViewedSeason } from '$lib/server/db';
import { filmSeason } from '$lib/server/film';
import { getStandings, groupLastYear } from '$lib/server/standings';

// An open competition: everybody sees how everybody is doing
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const season = getViewedSeason(locals);
	// All January the film of last year is on top
	const film = new Date().getMonth() === 0 && locals.role === 'participant' ? (filmSeason(locals)?.year ?? null) : null;
	if (!season) return { year: null, rows: [], lastYear: null, film };
	return {
		year: season.year,
		film,
		rows: getStandings(season, locals.personId).map(({ personId: _, ...row }) => row),
		lastYear: groupLastYear(season)
	};
};
