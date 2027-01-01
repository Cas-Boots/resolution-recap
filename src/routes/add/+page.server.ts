import type { PageServerLoad } from './$types';
import { getViewedSeason, getActivePeople, getActiveMetrics } from '$lib/server/db';
import { localDateString } from '$lib/seasonRules';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker');

	const season = getViewedSeason(locals);
	const people = getActivePeople();
	const metrics = getActiveMetrics();

	// Default to today, or the last day when adding to a finished season
	const now = localDateString();
	const today = season && season.year < Number(now.slice(0, 4)) ? `${season.year}-12-31` : now;

	return {
		authorized: true,
		season,
		people,
		metrics,
		today
	};
};
