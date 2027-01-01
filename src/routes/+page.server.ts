import type { PageServerLoad } from './$types';
import { getActiveMetrics, getActivePeople, getActiveSeason, getSeasonStatsFiltered, getSportTiles, getViewedSeason } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

type DashboardPeriod = 'today' | 'week' | 'month' | 'all';

function parsePeriod(value: string | null): DashboardPeriod {
	return value === 'today' || value === 'week' || value === 'month' ? value : 'all';
}

export const load: PageServerLoad = async ({ locals, depends, url }) => {
	depends('app:dashboard');
	requireRole(locals, 'tracker', 'admin');

	const season = getViewedSeason(locals);
	const isCurrent = !!season && season.id === getActiveSeason()?.id;
	// "This week" means nothing in a season that is over
	const period = isCurrent ? parsePeriod(url.searchParams.get('period')) : 'all';

	const tiles = getSportTiles();
	return {
		sportTiles: Object.fromEntries(getActivePeople().map((p) => [p.id, tiles(p.id)])),
		season: season ?? null,
		isCurrent,
		selectedPeriod: period,
		stats: season ? getSeasonStatsFiltered(season.id, period) : [],
		metrics: getActiveMetrics(),
		people: getActivePeople()
	};
};
