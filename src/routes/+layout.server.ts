import type { LayoutServerLoad } from './$types';
import { countProofToReview, getActiveSeason, getAllSeasons, getViewedSeason } from '$lib/server/db';

export const load: LayoutServerLoad = async ({ locals }) => {
	const canSwitch = locals.role === 'tracker' || locals.role === 'admin';
	const viewed = canSwitch ? getViewedSeason(locals) : undefined;
	return {
		proofToReview: locals.role === 'tracker' && viewed ? countProofToReview(viewed.id) : 0,
		role: locals.role,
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
