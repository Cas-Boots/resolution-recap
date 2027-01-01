import { json } from '@sveltejs/kit';
import type { Role } from '$lib/seasonRules';
import { getViewedSeason } from '$lib/server/db';
import type { Season } from '$lib/server/db';

/** Returns a 401 Response if `locals.role` is not one of the required roles; null otherwise. */
export function checkAuth(
	locals: App.Locals,
	...roles: Role[]
): Response | null {
	if (!roles.some((r) => r === locals.role)) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	return null;
}

/** Returns the season being viewed (normally the active one), or a 400 Response if none is set. */
export function getSeasonOrError(locals: App.Locals): { season: Season; error: null } | { season: null; error: Response } {
	const season = getViewedSeason(locals);
	if (!season) return { season: null, error: json({ error: 'No active season' }, { status: 400 }) };
	return { season, error: null };
}
