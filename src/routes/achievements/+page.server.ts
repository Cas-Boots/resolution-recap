import type { PageServerLoad } from './$types';
import { ACHIEVEMENTS, closest } from '#lib/achievements.ts';
import { localDateString } from '#lib/seasonRules.ts';
import { getAchievements } from '#lib/server/achievements.ts';
import { requireLogin } from '#lib/server/auth.ts';
import { getActivePeople, getViewedSeason } from '#lib/server/db/index.ts';

// Like the standings: everybody sees who has what, but only their own progress
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const season = getViewedSeason(locals);
	if (!season) return { year: null, finished: false, isMember: false, achievements: [], next: [], holders: {}, people: [] };
	const everybody = getAchievements(season);
	const people = getActivePeople();
	const own = locals.personId === undefined ? undefined : everybody.get(locals.personId);
	const finished = localDateString() > `${season.year}-12-31`;

	const holders = Object.fromEntries(
		ACHIEVEMENTS.map(({ key }) => [
			key,
			people
				.flatMap(({ id, name, emoji }) => {
					const date = everybody.get(id)?.find((e) => e.key === key)?.date;
					return date ? [{ name, emoji, date }] : [];
				})
				.sort((a, b) => a.date.localeCompare(b.date))
		])
	);
	return {
		year: season.year,
		finished,
		/** False with the reserve PIN, which is nobody in the group */
		isMember: !!own,
		achievements: own ?? ACHIEVEMENTS.map(({ key }) => ({ key, count: 0, target: null, date: null, entryId: null })),
		next: own && !finished ? closest(own) : [],
		holders,
		people: people
			.map(({ id, name, emoji }) => ({ name, emoji, count: everybody.get(id)?.filter((e) => e.date).length ?? 0 }))
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
	};
};
