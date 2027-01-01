import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getActiveSeason, getSeasonById } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { VIEW_SEASON_COOKIE } from '$lib/server/viewSeason';

// Choose which season to look at. This does not change the active season for anyone.
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	const deny = checkAuth(locals, 'tracker', 'admin');
	if (deny) return deny;

	const { seasonId } = await request.json();
	const season = Number.isInteger(seasonId) ? getSeasonById(seasonId) : undefined;
	if (!season) return json({ error: 'Unknown season' }, { status: 400 });

	if (season.id === getActiveSeason()?.id) {
		cookies.delete(VIEW_SEASON_COOKIE, { path: '/' });
	} else {
		// Expires by itself so nobody stays in an old season for days
		cookies.set(VIEW_SEASON_COOKIE, String(season.id), { path: '/', maxAge: 60 * 60 * 12 });
	}
	return json({ success: true });
};
