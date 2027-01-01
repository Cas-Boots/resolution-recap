import type { PageServerLoad } from './$types';
import {
	ACHIEVEMENTS,
	checkAndUnlockAchievements,
	getActiveMetrics,
	getActivePeople,
	getConsistencyScores,
	getEntriesForSeasonInRange,
	getGoalsForSeason,
	getLegacyBadgesForPerson,
	getPersonAchievements,
	getPersonalBests,
	getPersonXPStats,
	getPredictions,
	getStreaks,
	getStreakWarnings,
	getViewedSeason,
	getYearOverYearComparison
} from '$lib/server/db';
import type { StreakData } from '$lib/server/db';
import { localDateString, seasonDayOfYear } from '$lib/seasonRules';
import { getPlayerStats } from '$lib/leveling';
import { requireRole } from '$lib/server/auth';
import { getYearForecast } from '$lib/server/yearForecast';

/** Monday-based calendar weeks up to this day, counted the way getConsistencyScores counts active weeks. */
function calendarWeeks(year: number, dayOfYear: number): number {
	const daysBefore = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
	return Math.ceil((daysBefore + dayOfYear) / 7);
}

export const load: PageServerLoad = async ({ locals, params }) => {
	requireRole(locals, 'tracker', 'admin');

	const personId = Number(params.id);
	const season = getViewedSeason(locals);
	if (!season) {
		return { people: [] };
	}

	// Sport first: that is what the season is about
	const isSport = (m: { name: string }) => m.name.toLowerCase() === 'sporting';
	const metrics = getActiveMetrics().sort((a, b) => Number(isSport(b)) - Number(isSport(a)));
	const people = getActivePeople();
	const person = people.find(p => p.id === personId);
	
	if (!person) {
		return { season, people };
	}

	const goals = getGoalsForSeason(season.id).filter(g => g.person_id === personId);
	
	// Get all entries for this person this year
	const allEntries = getEntriesForSeasonInRange(season.id, `${season.year}-01-01`, `${season.year}-12-31`);
	const personEntries = allEntries
		.filter(e => e.person_id === personId)
		// Notes are for the tracker only
		.map(e => (locals.role === 'admin' ? { ...e, notes: null } : e));
	
	// Get streaks for each metric
	const streaks: Record<number, StreakData | undefined> = {};
	for (const metric of metrics) {
		const metricStreaks = getStreaks(season.id, metric.id);
		streaks[metric.id] = metricStreaks.find(s => s.person_id === personId);
	}

	// Build calendar data - count entries per day
	const calendarData: Record<string, { total: number; byMetric: Record<string, number> }> = {};
	for (const entry of personEntries) {
		if (!calendarData[entry.entry_date]) {
			calendarData[entry.entry_date] = { total: 0, byMetric: {} };
		}
		calendarData[entry.entry_date].total++;
		calendarData[entry.entry_date].byMetric[entry.metric_name] = 
			(calendarData[entry.entry_date].byMetric[entry.metric_name] || 0) + 1;
	}

	// Calculate comparison with others
	const otherPeople = people.filter(p => p.id !== personId);
	const comparisons: { personId: number; personName: string; personEmoji: string; metrics: Record<string, number> }[] = [];
	
	for (const other of otherPeople) {
		const otherEntries = allEntries.filter(e => e.person_id === other.id);
		const metrics: Record<string, number> = {};
		for (const entry of otherEntries) {
			metrics[entry.metric_name] = (metrics[entry.metric_name] || 0) + 1;
		}
		comparisons.push({
			personId: other.id,
			personName: other.name,
			personEmoji: other.emoji,
			metrics
		});
	}

	// Check and update achievements
	checkAndUnlockAchievements(season.id, personId);
	const unlockedAchievements = getPersonAchievements(season.id, personId);
	
	// Get legacy badges from historical seasons
	const legacyBadges = getLegacyBadgesForPerson(person.name);
	
	// Get XP stats for leveling system
	const xpStats = getPersonXPStats(season.id, personId);
	const playerStats = getPlayerStats(xpStats);

	// Day-of-year helper for time-based aggregations
	const currentDayOfYear = seasonDayOfYear(season.year);

	const allPersonalBests = getPersonalBests(season.id);
	const personalBests = allPersonalBests[personId] || [];

	const allConsistency = getConsistencyScores(season.id);
	const score = allConsistency.find(c => c.person_id === personId);
	const consistency = score ? { active: score.active_weeks, total: calendarWeeks(season.year, currentDayOfYear) } : null;

	const allStreakWarnings = getStreakWarnings(season.id);
	const streakWarnings = allStreakWarnings.filter(w => w.person_id === personId);

	const allYearOverYear = getYearOverYearComparison(season.id, currentDayOfYear);
	const yearOverYear = allYearOverYear.find(y => y.person_name === person.name) || null;

	const allPredictions = getPredictions(season.id, currentDayOfYear);
	const prediction = allPredictions.find(p => p.person_name === person.name) || null;

	return {
		role: locals.role === 'admin' ? ('admin' as const) : ('tracker' as const),
		season,
		dayOfYear: currentDayOfYear,
		finished: localDateString() > `${season.year}-12-31`,
		person,
		people,
		metrics,
		goals,
		streaks,
		entries: personEntries,
		calendarData,
		comparisons,
		achievements: unlockedAchievements,
		allAchievements: ACHIEVEMENTS,
		legacyBadges,
		playerStats,
		personalBests,
		consistency,
		streakWarnings,
		yearOverYear,
		prediction,
		forecast: locals.role === 'tracker' ? getYearForecast(season, person) : null
	};
};
