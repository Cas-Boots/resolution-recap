import { getGoalsWithProgress, getRecentEntries, getStreaksSimple, getTodayEntries, getViewedSeason, getWeeklyComparison } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';

/** What the dashboard shows below the scores; it comes after the page so that opens quickly. */
export const GET = endpoint({ allow: ['manager'] }, ({ locals }) => {
	const season = getViewedSeason(locals);
	return {
		recentEntries: season ? getRecentEntries(season.id, 10) : [],
		todayEntries: season ? getTodayEntries(season.id) : [],
		weeklyComparison: season ? getWeeklyComparison(season.id) : [],
		streaks: season ? getStreaksSimple(season.id) : [],
		goals: season ? getGoalsWithProgress(season.id) : []
	};
});
