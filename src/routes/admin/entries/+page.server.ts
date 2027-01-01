import type { PageServerLoad } from './$types';
import { getViewedSeason, getEntriesForSeason, getAllPeople, getAllMetrics, getAllAuditLogs } from '#lib/server/db/index.ts';
import { requireManager } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	if (!season) return { season: null, entries: [], deletedEntries: [], people: [], metrics: [], auditLogs: [] };

	// The admin does not get notes or photos
	const all = getEntriesForSeason(season.id, true).map((e) => ({
		id: e.id,
		person_id: e.person_id,
		person_name: e.person_name,
		person_emoji: e.person_emoji,
		metric_id: e.metric_id,
		entry_date: e.entry_date,
		tags: e.tags,
		deleted_at: e.deleted_at
	}));

	return {
		season: { year: season.year },
		entries: all.filter((e) => !e.deleted_at),
		deletedEntries: all.filter((e) => e.deleted_at),
		people: getAllPeople(),
		metrics: getAllMetrics(),
		auditLogs: getAllAuditLogs(50).map((log) => ({
			id: log.id,
			action: log.action,
			person_name: log.person_name,
			metric_name: log.metric_name,
			performed_at: log.performed_at,
			performed_by: log.performed_by,
			performed_by_person_id: log.performed_by_person_id
		}))
	};
};
