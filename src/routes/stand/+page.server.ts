import type { PageServerLoad } from './$types';
import { requireRole } from '$lib/server/auth';
import { FORECAST_FROM, goalChance, paceForSure } from '$lib/forecast';
import { localDateString, seasonDayOfYear } from '$lib/seasonRules';
import { getUsualPace, getViewedSeason, type Season } from '$lib/server/db';
import { filmSeason } from '$lib/server/film';
import { getStandings, groupLastYear } from '$lib/server/standings';

/** Only about yourself. Without a goal, in the first two weeks and when it is decided there is nothing to tell. */
function ownChance(season: Season, me: ReturnType<typeof getStandings>[number] | undefined) {
	const dayOfYear = seasonDayOfYear(season.year);
	const running = localDateString().startsWith(`${season.year}-`);
	if (!me?.goal || me.sport >= me.goal || !running || dayOfYear < FORECAST_FROM) return null;
	const progress = { count: me.sport, dayOfYear, year: season.year, usual: getUsualPace(season.year, me.name) };
	return { chance: goalChance(progress, me.goal), perWeek: paceForSure(progress, me.goal) };
}

// An open competition: everybody sees how everybody is doing
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	const season = getViewedSeason(locals);
	// All January the film of last year is on top
	const film = new Date().getMonth() === 0 && locals.role === 'participant' ? (filmSeason(locals)?.year ?? null) : null;
	if (!season) return { year: null, rows: [], lastYear: null, film, forecast: null };
	const rows = getStandings(season, locals.personId);
	return {
		year: season.year,
		film,
		forecast: ownChance(season, rows.find((r) => r.own)),
		rows: rows.map(({ personId: _, ...row }) => row),
		lastYear: groupLastYear(season)
	};
};
