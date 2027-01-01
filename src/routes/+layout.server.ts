import type { LayoutServerLoad } from './$types';
import { resolve } from '$app/paths';
import { photoBackupFailed } from '#lib/server/photoBackup.ts';
import { getLatestFeedId, getCustomSports, getCustomSportsWithUse, getActiveSeason, getAllPeople, getAllSeasons, getViewedSeason, isBoardGameKeeper, maySeeSeason } from '#lib/server/db/index.ts';

/** Profile photos by name, as the last part of their URL. */
function avatars(): Record<string, string> {
	const result: Record<string, string> = {};
	for (const p of getAllPeople()) {
		if (!p.photo) continue;
		result[p.name] = `${p.id}?v=${p.photo.slice(0, 8)}&small`;
		if (p.name === 'Bastiaan') result['Bas'] = result[p.name]; // that is his name in the 2025 results
	}
	return result;
}

/** Pages where a manager has to look at something, with how many things. */
const attention = (): Record<string, number> => ({
	[resolve('admin/sports')]: getCustomSportsWithUse().filter((s) => s.status === 'new').length,
	[resolve('admin/export')]: photoBackupFailed() ? 1 : 0
});

export const load: LayoutServerLoad = async ({ locals }) => {
	const { personId, isManager, usesReserveKey, locale } = locals;
	const loggedIn = personId !== undefined || isManager;
	return {
		/** Who is using the app; null without a login */
		me: loggedIn ? { personId: personId ?? null, isManager, usesReserveKey, keepsBoardGames: isBoardGameKeeper(locals) } : null,
		locale,
		avatars: loggedIn ? avatars() : {},
		customSports: loggedIn ? getCustomSports() : [],
		latestFeedId: personId !== undefined ? getLatestFeedId(personId) : 0,
		attention: isManager ? attention() : {},
		seasonSwitch: loggedIn
			? {
					seasons: getAllSeasons().filter((s) => maySeeSeason(s, isManager)).map(({ id, year, name }) => ({ id, year, name })),
					viewedId: getViewedSeason(locals)?.id ?? null,
					activeId: getActiveSeason()?.id ?? null
				}
			: null
	};
};
