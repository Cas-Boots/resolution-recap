import * as v from 'valibot';
import { getActiveSeason, getSeasonById, maySeeSeason } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { Id } from '#lib/server/schemas.ts';
import { VIEW_SEASON_COOKIE } from '#lib/server/viewSeason.ts';

/** Choose which season to look at. This does not change the active season for anyone. */
export const POST = endpoint({ allow: ['person', 'manager'], body: v.object({ seasonId: Id }) }, ({ body, cookies, locals }) => {
	const season = getSeasonById(body.seasonId);
	if (!season || !maySeeSeason(season, locals.isManager)) return problem(400, 'Unknown season');

	if (season.id === getActiveSeason()?.id) {
		cookies.delete(VIEW_SEASON_COOKIE, { path: '/' });
	} else {
		// Expires by itself so nobody stays in an old season for days
		cookies.set(VIEW_SEASON_COOKIE, String(season.id), { path: '/', maxAge: 60 * 60 * 12 });
	}
	return { success: true };
});
