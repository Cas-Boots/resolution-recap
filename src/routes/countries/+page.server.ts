import type { PageServerLoad } from './$types';
import { requireManager } from '#lib/server/auth.ts';
import { getViewedSeason, getActivePeople, getCountriesVisitedForSeason } from '#lib/server/db/index.ts';
import { getSortedCountries } from '#lib/countries.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	return {
		season,
		people: getActivePeople(),
		visits: season ? getCountriesVisitedForSeason(season.id) : [],
		countries: getSortedCountries()
	};
};
