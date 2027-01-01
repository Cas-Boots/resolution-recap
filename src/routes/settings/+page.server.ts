import type { PageServerLoad } from './$types';
import { getBoardGameKeeperId, getInviteToken, getPersonIdsWithPin, getAllPeople, getAllMetrics, getViewedSeason, getGoalsForSeason, getCountriesVisitedForSeason } from '$lib/server/db';
import { getSortedCountries } from '$lib/countries';
import { goalChangeDeadline, goalsLocked, localDateString } from '$lib/seasonRules';
import { photoBackupStatus } from '$lib/server/photoBackup';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker');

	const people = getAllPeople();
	const metrics = getAllMetrics();
	const season = getViewedSeason(locals);
	const goals = season ? getGoalsForSeason(season.id) : [];
	const countriesVisited = season ? getCountriesVisitedForSeason(season.id) : [];
	const availableCountries = getSortedCountries();

	return {
		people,
		personIdsWithPin: getPersonIdsWithPin(),
		boardGameKeeperId: getBoardGameKeeperId(),
		inviteToken: getInviteToken(),
		goalDeadline: season ? goalChangeDeadline(season.year) : null,
		goalsLocked: season ? goalsLocked(season.year, localDateString()) : false,
		metrics,
		photoBackup: photoBackupStatus(),
		season,
		goals,
		countriesVisited,
		availableCountries
	};
};
