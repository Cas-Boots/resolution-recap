import type { LayoutServerLoad } from './$types';
import { getActiveSeason, getAllSeasons, getViewedSeason } from '$lib/server/db';

export const load: LayoutServerLoad = async ({ locals }) => {
	const canSwitch = locals.role === 'tracker' || locals.role === 'admin';
	return {
		role: locals.role,
		locale: locals.locale,
		seasonSwitch: canSwitch
			? {
					seasons: getAllSeasons().map(({ id, year, name }) => ({ id, year, name })),
					viewedId: getViewedSeason(locals)?.id ?? null,
					activeId: getActiveSeason()?.id ?? null
				}
			: null
	};
};
