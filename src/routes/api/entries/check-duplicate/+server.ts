import { checkDuplicateEntry, getSeasonByYear } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { DuplicateQuery } from '$lib/server/schemas';

export const GET = endpoint({ allow: ['tracker', 'admin'], query: DuplicateQuery }, ({ query }) => {
	const season = getSeasonByYear(Number(query.entryDate.slice(0, 4)));
	if (!season) return problem(400, 'There is no season for this date');

	const existing = checkDuplicateEntry(season.id, query.personId, query.metricId, query.entryDate);
	return {
		isDuplicate: !!existing,
		existing: existing
			? {
					id: existing.id,
					personName: existing.person_name,
					metricName: existing.metric_name,
					entryDate: existing.entry_date,
					tags: existing.tags
				}
			: null
	};
});
