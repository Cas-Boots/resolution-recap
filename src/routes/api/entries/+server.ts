import {
	deletedByPerson,
	getActiveSeason,
	getEntriesForPerson,
	getEntriesForSeason,
	getEntry,
	softDeleteEntries,
	undeleteEntries,
	updateEntry
} from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { checkTag, logEntry } from '#lib/server/logEntry.ts';
import { EntriesQuery, EntryCreateSchema, EntryDeleteSchema, EntryUpdateSchema } from '#lib/server/schemas.ts';

export const GET = endpoint({ allow: ['manager'], query: EntriesQuery, season: true }, ({ query, season }) => {
	const seasonId = query.seasonId ?? season.id;
	return query.personId
		? getEntriesForPerson(seasonId, query.personId, query.limit)
		: getEntriesForSeason(seasonId, query.includeDeleted === 'true');
});

export const POST = endpoint({ allow: ['person', 'manager'], body: EntryCreateSchema }, ({ locals, body }) => {
	const result = logEntry(body, locals);
	if ('error' in result) return problem(result.status, result.error);
	return Response.json({ ...result.entry, newAchievements: result.newAchievements }, { status: result.isNew ? 201 : 200 });
});

export const PUT = endpoint({ allow: ['manager'], body: EntryUpdateSchema }, ({ locals, body }) => {
	if (!getEntry(body.id)) return problem(404, 'Not found');
	const checked = checkTag(body.metricId, body.tags);
	if ('error' in checked) return problem(400, checked.error);
	updateEntry(body.id, body.personId, body.metricId, body.entryDate, locals.personId, checked.tag);
	return { success: true };
});

/** Deletes entries, or brings them back with `action: 'undelete'`. */
export const DELETE = endpoint({ allow: ['person', 'manager'], body: EntryDeleteSchema }, ({ locals, body }) => {
	const { ids, action } = body;
	if (!locals.isManager) {
		const entry = ids.length === 1 ? getEntry(ids[0]) : undefined;
		if (!entry || entry.person_id !== locals.personId || entry.season_id !== getActiveSeason()?.id) {
			return problem(403, 'You can only delete your own entries');
		}
		const allowed = action === 'undelete' ? entry.deleted_at && deletedByPerson(entry.id, entry.person_id) : !entry.deleted_at;
		if (!allowed) return problem(403, 'You can only bring back what you deleted yourself');
	}
	if (action === 'undelete') undeleteEntries(ids, locals.personId);
	else softDeleteEntries(ids, locals.personId);
	return { success: true };
});
