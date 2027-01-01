import { isSporting } from '$lib/metrics';
import type { PageServerLoad } from './$types';
import { getViewedSeason, getSeasonStatsInRange, getActiveMetrics, getActivePeople, getGoalsForSeason, getMonthlyStats, getStreaks, getEntriesForSeason } from '$lib/server/db';
import type { StreakData } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'tracker');

	const season = getViewedSeason(locals);
	const streaks: Record<number, StreakData[]> = {};
	if (!season) return { season: null, people: [], metrics: [], stats: [], goals: [], monthly: [], streaks, entries: [], selectedPersonId: null };

	const people = getActivePeople();
	const metrics = getActiveMetrics();
	for (const metric of metrics) streaks[metric.id] = getStreaks(season.id, metric.id);
	const requested = Number(url.searchParams.get('person'));

	return {
		season: { year: season.year },
		people,
		// Sport first, as everywhere else
		metrics: metrics.sort((a, b) => Number(isSporting(b.name)) - Number(isSporting(a.name))),
		stats: getSeasonStatsInRange(season.id, `${season.year}-01-01`, `${season.year}-12-31`),
		goals: getGoalsForSeason(season.id),
		monthly: getMonthlyStats(season.id),
		streaks,
		entries: getEntriesForSeason(season.id).map(({ entry_date, person_name, metric_name, tags, notes }) => ({ entry_date, person_name, metric_name, tags, notes })),
		selectedPersonId: people.some((p) => p.id === requested) ? requested : null
	};
};
