import type { PageServerLoad } from './$types';
import { goalChangeDeadline, goalsLocked, localDateString } from '#lib/seasonRules.ts';
import { requireManager } from '#lib/server/auth.ts';
import { getActiveMetrics, getActivePeople, getAllMetrics, getAllPeople, getEntriesForSeason, getGoalsForSeason, getInviteToken, getPersonIdsWithPin, getPersonIdsWithPush, getStreaks, getViewedSeason, type Season } from '#lib/server/db/index.ts';

const DAY = 86_400_000;

/** When everybody last logged something, to see who has gone quiet */
function getActivity(season: Season) {
	const today = localDateString();
	const finished = today > `${season.year}-12-31`;
	const entries = getEntriesForSeason(season.id);
	const streaks = finished ? [] : getActiveMetrics().flatMap((m) => getStreaks(season.id, m.id));
	return getActivePeople().map(({ id }) => {
		const lastEntry = entries.reduce<string | null>((latest, e) => (e.person_id === id && e.entry_date > (latest ?? '') ? e.entry_date : latest), null);
		return {
			personId: id,
			lastEntry,
			/** null when there is nothing, or when the season is over */
			daysSince: lastEntry && !finished ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastEntry)) / DAY)) : null,
			streak: Math.max(0, ...streaks.filter((s) => s.person_id === id).map((s) => s.current_daily_streak))
		};
	});
}

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	const season = getViewedSeason(locals);
	return {
		people: getAllPeople(),
		personIdsWithPin: getPersonIdsWithPin(),
		personIdsWithPush: getPersonIdsWithPush(),
		inviteToken: getInviteToken(),
		metrics: getAllMetrics(),
		season,
		goals: season ? getGoalsForSeason(season.id) : [],
		goalDeadline: season ? goalChangeDeadline(season.year) : null,
		goalsLocked: season ? goalsLocked(season.year, localDateString()) : false,
		activity: season ? getActivity(season) : []
	};
};
