import type { PageServerLoad } from './$types';
import { requireManager } from '#lib/server/auth.ts';
import { localDateString, seasonDayOfYear } from '#lib/seasonRules.ts';
import {
	getHistoricalSeasons,
	getAllTimeLeaderboard,
	getLegacyBadgesForPerson,
	getYearOverYearComparison,
	getPersonalRecords,
	getPredictions,
	getViewedSeason
} from '#lib/server/db/index.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	const dayOfYear = season ? seasonDayOfYear(season.year) : 1;

	return {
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
