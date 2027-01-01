import { isCake } from '$lib/metrics';
import { localDateString } from '$lib/seasonRules';
import type { Standing } from '$lib/standings';
import { getActiveMetrics, getActivePeople, getGoalsForSeason, getSeasonByYear, getSeasonStatsInRange, type Season } from './db';

export const sportingMetric = () => getActiveMetrics().find((m) => m.name.toLowerCase() === 'sporting');

/** Monday of the week of this date, but never before the season starts */
function weekStart(year: number, now: Date): string {
	const monday = localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
	return monday < `${year}-01-01` ? `${year}-01-01` : monday;
}

export function getStandings(season: Season, personId: number | undefined, now = new Date()): (Standing & { personId: number })[] {
	const today = localDateString(now);
	const sporting = sportingMetric()?.id;
	const cake = getActiveMetrics().find((m) => isCake(m.name))?.id;
	const goals = getGoalsForSeason(season.id).filter((g) => g.metric_id === sporting);
	const year = getSeasonStatsInRange(season.id, `${season.year}-01-01`, `${season.year}-12-31`);
	const week = getSeasonStatsInRange(season.id, weekStart(season.year, now), today);
	const count = (rows: typeof year, person: number, metric?: number) => rows.find((r) => r.person_id === person && r.metric_id === metric)?.count ?? 0;
	return getActivePeople().map((p) => ({
		personId: p.id,
		name: p.name,
		emoji: p.emoji,
		own: p.id === personId,
		goal: goals.find((g) => g.person_id === p.id)?.target ?? null,
		sport: count(year, p.id, sporting),
		week: count(week, p.id, sporting),
		cake: count(year, p.id, cake)
	}));
}

/** How often the whole group had worked out on this day a year ago; null without that season. */
export function groupLastYear(season: Season, now = new Date()): number | null {
	const previous = getSeasonByYear(season.year - 1);
	const sporting = sportingMetric()?.id;
	if (!previous) return null;
	const today = localDateString(now);
	return getSeasonStatsInRange(previous.id, `${previous.year}-01-01`, `${previous.year}${today.slice(4)}`)
		.filter((r) => r.metric_id === sporting)
		.reduce((sum, r) => sum + r.count, 0);
}
