import type { PageServerLoad } from './$types';
import { localDateString, seasonDayOfYear } from '$lib/seasonRules';
import {
	getHistoricalSeasons,
	getAllTimeLeaderboard,
	getLegacyBadgesForPerson,
	getYearOverYearComparison,
	getPersonalRecords,
	getPredictions,
	getViewedSeason
} from '$lib/server/db';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.role !== 'tracker') {
		return { authorized: false as const };
	}

	const season = getViewedSeason(locals);
	const dayOfYear = season ? seasonDayOfYear(season.year) : 1;

	return {
		authorized: true as const,
		season,
		dayOfYear,
		finished: season ? localDateString() > `${season.year}-12-31` : false,
		historicalSeasons: getHistoricalSeasons(),
		allTime: getAllTimeLeaderboard().map((stats) => ({
			...stats,
			badges: getLegacyBadgesForPerson(stats.person_name)
		})),
		yearOverYear: season ? getYearOverYearComparison(season.id, dayOfYear) : [],
		personalRecords: season ? getPersonalRecords(season.id, dayOfYear) : [],
		predictions: season ? getPredictions(season.id, dayOfYear) : []
	};
};
