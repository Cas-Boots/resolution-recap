import type { PageServerLoad } from './$types';
import { getActivePeople, getEntriesForSeason, getViewedSeason } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { photoRequired } from '$lib/seasonRules';

// Everyone's photo proof. Tracker only: for participants each other's entries stay a surprise.
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker');
	const season = getViewedSeason(locals);
	const people = getActivePeople().map(({ id, name, emoji }) => ({ id, name, emoji }));
	const entries = season ? getEntriesForSeason(season.id).filter((e) => people.some((p) => p.id === e.person_id)) : [];

	return {
		season,
		photoRequired: season ? photoRequired(season.year) : false,
		people,
		entries: entries.map((e) => ({
			id: e.id,
			personId: e.person_id,
			metric: e.metric_name,
			date: e.entry_date,
			tags: e.tags,
			hasPhoto: !!e.photo
		}))
	};
};
