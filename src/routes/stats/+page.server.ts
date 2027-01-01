import type { PageServerLoad } from './$types';
import {
	getActiveMetrics,
	getActivePeople,
	getConsistencyScores,
	getDailyStats,
	getDayOfWeekStats,
	getGoalsForSeason,
	getHistoricalSeasons,
	getMonthlyStats,
	getPersonalBests,
	getPreviousSportingSeason,
	getSeasonStatsInRange,
	getSportingBaselines,
	getSportTotals,
	getStreaks,
	getStreakWarnings,
	getViewedSeason
} from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { localDateString } from '$lib/seasonRules';

const TABS = ['overview', 'goals', 'monthly', 'streaks', 'calendar', 'insights', 'compare'] as const;
type Tab = (typeof TABS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Last season's sporting result per person. The history knows Bastiaan as Bas. */
function baselinesById(year: number, people: { id: number; name: string }[]): Record<number, number> {
	const byName = getSportingBaselines(year);
	const result: Record<number, number> = {};
	for (const person of people) {
		const baseline = byName.get(person.name) ?? (person.name === 'Bastiaan' ? byName.get('Bas') : undefined);
		if (baseline) result[person.id] = baseline.final_score;
	}
	return result;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'tracker');

	const param = url.searchParams.get('tab');
	const activeTab: Tab = TABS.find((t) => t === param) ?? 'overview';
	const season = getViewedSeason(locals);
	if (!season) return { season: null, activeTab };

	// Sport is the contest, so it comes first
	const isSport = (name: string) => name.toLowerCase() === 'sporting';
	const metrics = getActiveMetrics().sort((a, b) => Number(isSport(b.name)) - Number(isSport(a.name)));
	const people = getActivePeople();

	// Only the ranking can be limited to a period; other tabs always cover the whole season
	const yearStart = `${season.year}-01-01`;
	const yearEnd = `${season.year}-12-31`;
	const dateParam = (name: string, fallback: string) => {
		const value = url.searchParams.get(name);
		return activeTab === 'overview' && value && DATE.test(value) && !isNaN(Date.parse(value)) ? value : fallback;
	};
	const startDate = dateParam('startDate', yearStart);
	const endDate = dateParam('endDate', yearEnd);

	const on = <T>(tabs: Tab[], query: () => T, empty: T): T => (tabs.includes(activeTab) ? query() : empty);

	return {
		season,
		activeTab,
		today: localDateString(),
		startDate,
		endDate,
		metrics,
		people,
		stats: getSeasonStatsInRange(season.id, startDate, endDate),
		baselines: on(['overview', 'goals'], () => baselinesById(season.year, people), {}),
		baselineYear: getPreviousSportingSeason(season.year)?.year ?? season.year - 1,
		sportTotals: on(['overview'], () => getSportTotals(season.id), []),
		pastSeasons: on(['overview'], getHistoricalSeasons, []),
		goals: on(['goals'], () => getGoalsForSeason(season.id), []),
		monthlyStats: on(['monthly', 'compare'], () => getMonthlyStats(season.id), []),
		dailyStats: on(['goals', 'calendar'], () => getDailyStats(season.id), []),
		streaks: on(['streaks'], () => Object.fromEntries(metrics.map((m) => [m.id, getStreaks(season.id, m.id)])), {}),
		streakWarnings: on(['streaks'], () => getStreakWarnings(season.id), []),
		dayOfWeekStats: on(['insights'], () => getDayOfWeekStats(season.id), []),
		personalBests: on(['insights'], () => getPersonalBests(season.id), {}),
		consistencyScores: on(['insights'], () => getConsistencyScores(season.id), [])
	};
};
