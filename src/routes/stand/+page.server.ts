import type { PageServerLoad } from './$types';
import { requireLogin } from '#lib/server/auth.ts';
import { getHistoricalSeasons, getViewedSeason } from '#lib/server/db/index.ts';
import { filmSeason } from '#lib/server/film.ts';
import { getYearForecast } from '#lib/server/yearForecast.ts';
import { getStandings, groupLastYear } from '#lib/server/standings.ts';

// An open competition: everybody sees how everybody is doing
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const season = getViewedSeason(locals);
	const now = new Date();
	const finished = !!season && season.year < now.getFullYear();
	// All January the film of last year is on top, and looking back at a year always shows its film
	const film = (finished || now.getMonth() === 0) && locals.personId !== undefined ? (filmSeason(locals)?.year ?? null) : null;
	const earlier = getHistoricalSeasons().map((s) => s.year);
	if (!season) return { year: null, finished, earlier, rows: [], lastYear: null, film, own: null };
	const rows = getStandings(season, locals.personId);
	const me = rows.find((r) => r.own);
	return {
		year: season.year,
		finished,
		/** Years with a final result, newest first */
		earlier,
		film,
		own: me ? getYearForecast(season, { id: me.personId, name: me.name }) : null,
		rows: rows.map(({ personId: _, ...row }) => row),
		lastYear: groupLastYear(season, finished ? new Date(season.year, 11, 31) : now)
	};
};
