import { achievementsOf, type Earned } from '#lib/achievements.ts';
import { isCake } from '#lib/metrics.ts';
import { canonicalSportTag } from '#lib/sports.ts';
import { getActiveMetrics, getActivePeople, getCountedEntries, getGoalsForSeason, getSeasonByYear, getSportingMetric, type Season } from './db';

/** "Other" can be anything, so it is no sport of its own */
function sportOf(tags: string | null): string | null {
	const sport = tags ? canonicalSportTag(tags) : '';
	return sport && sport !== 'other' ? sport : null;
}

/** What everybody earned in a season, by person. Worked out from the logs, so an undone or voted-out one takes it back. */
export function getAchievements(season: Season): Map<number, Earned[]> {
	const sporting = getSportingMetric()?.id;
	const cake = getActiveMetrics().find((m) => isCake(m.name))?.id;
	const goals = getGoalsForSeason(season.id).filter((g) => g.metric_id === sporting);
	const previous = getSeasonByYear(season.year - 1);
	const lastYear = previous ? getCountedEntries(previous.id).filter((e) => e.metric_id === sporting) : [];
	return achievementsOf(
		getActivePeople().map(({ id }) => {
			const before = lastYear.filter((e) => e.person_id === id);
			return {
				id,
				goal: goals.find((g) => g.person_id === id)?.target ?? null,
				lastYear: before.length > 0 ? new Set(before.flatMap((e) => sportOf(e.tags) ?? [])) : null
			};
		}),
		getCountedEntries(season.id)
			.filter((e) => e.metric_id === sporting || e.metric_id === cake)
			.map((e) => ({ id: e.id, person: e.person_id, date: e.entry_date, sport: e.metric_id === sporting ? sportOf(e.tags) : null, cake: e.metric_id === cake }))
	);
}

export const earnedKeys = (season: Season, personId: number): string[] =>
	(getAchievements(season).get(personId) ?? []).filter((e) => e.date).map((e) => e.key);

/** What each entry of these seasons earned, for under the photo */
export function getEarnedByEntry(seasons: Season[]): Record<number, string[]> {
	const byEntry: Record<number, string[]> = {};
	for (const earned of seasons.flatMap((season) => [...getAchievements(season).values()].flat())) {
		if (earned.entryId !== null) (byEntry[earned.entryId] ??= []).push(earned.key);
	}
	return byEntry;
}
