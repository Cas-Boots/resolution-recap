import type { PageServerLoad } from './$types';
import { getViewedSeason, getActivePeople, getActiveMetrics } from '#lib/server/db/index.ts';
import { localDateString } from '#lib/seasonRules.ts';
import { requireManager } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	const people = getActivePeople();
	const metrics = getActiveMetrics();

	// Default to today, or the last day when adding to a finished season
	const now = localDateString();
	const today = season && season.year < Number(now.slice(0, 4)) ? `${season.year}-12-31` : now;

	return {
		season,
		people,
		metrics,
		today
	};
};
