import { json } from '@sveltejs/kit';
import {
	getActiveSeason,
	getEntriesForPerson,
	getEntriesForSeason,
	getEntry,
	softDeleteEntries,
	undeleteEntries,
	updateEntry
} from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { checkTag, logEntry } from '$lib/server/logEntry';
import { EntriesQuery, EntryCreateSchema, EntryDeleteSchema, EntryUpdateSchema } from '$lib/server/schemas';

export const GET = endpoint({ allow: ['tracker', 'admin'], query: EntriesQuery, season: true }, ({ query, locals, season }) => {
	const seasonId = query.seasonId ?? season.id;
	const entries = query.personId
		? getEntriesForPerson(seasonId, query.personId, query.limit)
		: getEntriesForSeason(seasonId, locals.role === 'admin' && query.includeDeleted === 'true');
	// Notes are private to the tracker
	return locals.role === 'admin' ? entries.map(({ notes: _notes, ...rest }) => rest) : entries;
});

export const POST = endpoint({ allow: ['tracker', 'participant'], body: EntryCreateSchema }, ({ locals, body }) => {
	const result = logEntry(body, locals);
	if ('error' in result) return problem(result.status, result.error);
	return json({ ...result.entry, newAchievements: result.newAchievements }, { status: result.isNew ? 201 : 200 });
});

export const PUT = endpoint({ allow: ['tracker', 'admin'], body: EntryUpdateSchema }, ({ locals, body }) => {
	if (!getEntry(body.id)) return problem(404, 'Not found');
	const checked = checkTag(body.metricId, body.tags);
	if ('error' in checked) return problem(400, checked.error);
	updateEntry(body.id, body.personId, body.metricId, body.entryDate, locals.role === 'admin' ? 'admin' : 'tracker', checked.tag);
	return { success: true };
});

/** Deletes entries, or brings them back with `action: 'undelete'`. */
export const DELETE = endpoint({ allow: ['tracker', 'admin', 'participant'], body: EntryDeleteSchema }, ({ locals, body }) => {
	const { ids, action } = body;
	if (locals.role === 'participant') {
		const entry = ids.length === 1 && !action ? getEntry(ids[0]) : undefined;
		if (!entry || entry.deleted_at || entry.person_id !== locals.personId || entry.season_id !== getActiveSeason()?.id) {
			return problem(403, 'You can only delete your own entries');
		}
	}
	const performedBy = locals.role === 'admin' ? 'admin' : 'tracker';
	if (action === 'undelete') undeleteEntries(ids, performedBy);
	else softDeleteEntries(ids, performedBy, locals.personId);
	return { success: true };
});
