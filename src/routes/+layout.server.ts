import type { LayoutServerLoad } from './$types';
import type { Role } from '$lib/seasonRules';
import { photoBackupFailed } from '$lib/server/photoBackup';
import { getLatestFeedId, getCustomSports, getCustomSportsWithUse, getActiveSeason, getAllPeople, getAllSeasons, getViewedSeason, isBoardGameKeeper } from '$lib/server/db';

/** Profile photos by name, as the last part of their URL. */
function avatars(locals: App.Locals): Record<string, string> {
	const result: Record<string, string> = {};
	if (!locals.role) return result;
	for (const p of getAllPeople()) {
		if (!p.photo) continue;
		result[p.name] = `${p.id}?v=${p.photo.slice(0, 8)}`;
		if (p.name === 'Bastiaan') result['Bas'] = result[p.name]; // that is his name in the 2025 results
	}
	return result;
}

/** The other logins of this device, to switch to. */
function otherLogins(locals: App.Locals): { role: Role; name: string | null }[] {
	return locals.sessions.slice(1).map(({ role, personId }) => ({
		role,
		name: getAllPeople().find((p) => p.id === personId)?.name ?? null
	}));
}

export const load: LayoutServerLoad = async ({ locals }) => {
	const canSwitch = locals.role === 'tracker' || locals.role === 'admin';
	const self = locals.sessions.find((s) => s.role === 'participant');
	const hasLogin = (role: Role) => locals.sessions.some((s) => s.role === role);
	const viewed = canSwitch ? getViewedSeason(locals) : undefined;
	return {
		sportsToReview: hasLogin('admin') ? getCustomSportsWithUse().filter((s) => s.status === 'new').length : 0,
		customSports: locals.role ? getCustomSports() : [],
		photoBackupFailed: hasLogin('tracker') && photoBackupFailed(),
		latestFeedId: self ? getLatestFeedId(self.personId) : 0,
		keepsBoardGames: isBoardGameKeeper(self ?? {}),
		role: locals.role,
		otherLogins: otherLogins(locals),
		avatars: avatars(locals),
		locale: locals.locale,
		seasonSwitch: canSwitch
			? {
					seasons: getAllSeasons().map(({ id, year, name }) => ({ id, year, name })),
					viewedId: viewed?.id ?? null,
					activeId: getActiveSeason()?.id ?? null
				}
			: null
	};
};
