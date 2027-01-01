import type { PageServerLoad } from './$types';
import { requireRole } from '$lib/server/auth';
import { getViewedSeason } from '$lib/server/db';
import { getStandings, groupLastYear } from '$lib/server/standings';

// An open competition: everybody sees how everybody is doing
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const season = getViewedSeason(locals);
	if (!season) return { year: null, rows: [], lastYear: null };
	return {
		year: season.year,
		rows: getStandings(season, locals.personId).map(({ personId: _, ...row }) => row),
		lastYear: groupLastYear(season)
	};
};
