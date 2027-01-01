import type { PageServerLoad } from './$types';
import { getViewedSeason, getActivePeople, getCountriesVisitedForSeason } from '$lib/server/db';
import { getSortedCountries } from '$lib/countries';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.role !== 'tracker') {
		return { authorized: false as const };
	}

	const season = getViewedSeason(locals);
	return {
		authorized: true as const,
		season,
		people: getActivePeople(),
		visits: season ? getCountriesVisitedForSeason(season.id) : [],
		countries: getSortedCountries()
	};
};
