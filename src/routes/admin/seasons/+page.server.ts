import type { PageServerLoad } from './$types';
import { requireManager } from '#lib/server/auth.ts';
import { getAllMetrics, getAllPeople, getAllSeasons, getGoalsForSeason, getViewedSeason } from '#lib/server/db/index.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	const season = getViewedSeason(locals);
	return {
		seasons: getAllSeasons(),
		// For what we track, and the goals for it
		season,
		metrics: getAllMetrics(),
		people: getAllPeople(),
		goals: season ? getGoalsForSeason(season.id) : []
	};
};
