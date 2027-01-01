import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import {
	getEntriesForSeason,
	getEntriesForPerson,
	createEntry,
	updateEntry,
	softDeleteEntry,
	softDeleteEntries,
	undeleteEntry,
	undeleteEntries,
	getViewedSeason,
	getActiveSeason,
	getSeasonByYear,
	getEntry,
	getEntryByClientId,
	getGoal,
	getAllMetrics,
	checkAndUnlockAchievements,
	ACHIEVEMENTS,
	resolveSportTag
} from '$lib/server/db';
import { announceEntry } from '$lib/server/push';
import { checkAuth } from '$lib/server/handlers';
import { decodePhoto, removePhoto, savePhoto } from '$lib/server/photos';
import { localDateString, photoRequired } from '$lib/seasonRules';
import { EntryCreateSchema, EntryUpdateSchema, EntryDeleteSchema } from '$lib/server/schemas';

function parseTagList(rawTags: unknown): string[] {
	if (rawTags === undefined || rawTags === null) return [];

	if (Array.isArray(rawTags)) {
		return rawTags
			.map((tag) => String(tag).trim())
			.filter(Boolean);
	}

	const value = String(rawTags).trim();
	if (!value) return [];

	try {
		const parsed = JSON.parse(value);
		if (Array.isArray(parsed)) {
			return parsed
				.map((tag) => String(tag).trim())
				.filter(Boolean);
		}
	} catch {
		// fallback to comma-separated parsing
	}

	return value
		.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean);
}

function isSporting(metricId: number): boolean {
	return getAllMetrics().find((m) => m.id === metricId)?.name.toLowerCase() === 'sporting';
}

function normalizeSingleSportTag(metricId: number, rawTags: unknown): { ok: true; tags: string | null } | { ok: false; error: string } {
	const parsedTags = parseTagList(rawTags);

	if (!isSporting(metricId)) {
		return { ok: true, tags: parsedTags.length > 0 ? parsedTags.join(',') : null };
	}

	if (parsedTags.length === 0) {
		return {
			ok: false,
			error: 'Sporting entries require exactly one activity type.'
		};
	}

	if (parsedTags.length > 1) {
		return {
			ok: false,
			error: 'Only one sporting activity is allowed per entry. Add separate entries for multiple activities.'
		};
	}

	return { ok: true, tags: parsedTags[0] || null };
}

export const GET: RequestHandler = async ({ url, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'admin');
	if (deny) return deny;

	const seasonId = url.searchParams.get('seasonId');
	const personId = url.searchParams.get('personId');
	const limit = url.searchParams.get('limit');
	const includeDeleted = url.searchParams.get('includeDeleted') === 'true';
	const parsedSeasonId = seasonId ? parseInt(seasonId) : NaN;
	if (seasonId && !Number.isFinite(parsedSeasonId)) {
		return json({ error: 'Invalid seasonId' }, { status: 400 });
	}
	const season = seasonId ? { id: parsedSeasonId } : getViewedSeason(locals);

	if (!season) {
		return json({ error: 'No active season' }, { status: 400 });
	}

	// If personId is provided, return entries for that person
	if (personId) {
		const parsedPersonId = parseInt(personId);
		if (!Number.isFinite(parsedPersonId)) {
			return json({ error: 'Invalid personId' }, { status: 400 });
		}
		const entries = getEntriesForPerson(season.id, parsedPersonId, limit ? parseInt(limit) : 20);
		return json(entries);
	}

	// Admin can see deleted entries, tracker cannot
	const showDeleted = locals.role === 'admin' && includeDeleted;
	const entries = getEntriesForSeason(season.id, showDeleted);
	
	// For admin, strip notes from response
	if (locals.role === 'admin') {
		const sanitized = entries.map(({ notes, ...rest }) => rest);
		return json(sanitized);
	}

	return json(entries);
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const parsed = v.safeParse(EntryCreateSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { personId, metricId, entryDate, notes, tags, photo, caption, clientId } = parsed.output;
	const photos = parsed.output.photos ?? (photo ? [photo] : []);

	if (locals.role === 'participant' && personId !== locals.personId) return json({ error: 'You can only log for yourself' }, { status: 403 });
	// Sent before, but the phone never got the answer
	const sentBefore = clientId ? getEntryByClientId(clientId, personId) : undefined;
	if (sentBefore) return json({ ...sentBefore, newAchievements: [] });

	// The date decides the season, so a late 2026 entry (or one queued offline) doesn't end up in 2027
	const season = getSeasonByYear(Number(entryDate.slice(0, 4)));
	if (!season) return json({ error: 'There is no season for this date' }, { status: 400 });

	if (locals.role === 'participant') {
		if (season.id !== getActiveSeason()?.id || entryDate > localDateString()) {
			return json({ error: 'Date must be within the current season and not in the future' }, { status: 400 });
		}
		const sporting = getAllMetrics().find((m) => m.is_active && m.name.toLowerCase() === 'sporting');
		if (sporting && !getGoal(season.id, personId, sporting.id)) {
			return json({ error: 'Set your sporting goal first' }, { status: 400 });
		}
	}

	const normalized = normalizeSingleSportTag(metricId, tags);
	if (!normalized.ok) {
		return json({ error: normalized.error }, { status: 400 });
	}

	const photoBytes = photos.map(decodePhoto).filter((bytes) => bytes !== null);
	if (photoBytes.length < photos.length) return json({ error: 'Photo must be a JPEG of at most 350 KB' }, { status: 400 });
	if (photoBytes.length === 0 && photoRequired(season.year)) {
		return json({ error: 'A photo is required' }, { status: 400 });
	}

	// Last check, because this may add a new sport
	const sportTag = isSporting(metricId) && normalized.tags ? resolveSportTag(normalized.tags) : normalized.tags;
	if (isSporting(metricId) && !sportTag) return json({ error: 'This cannot be the name of a sport' }, { status: 400 });

	const photoNames: string[] = [];
	let entry;
	try {
		for (const bytes of photoBytes) photoNames.push(savePhoto(bytes));
		entry = createEntry(season.id, personId, metricId, entryDate, notes, sportTag || undefined, photoNames, locals.personId, caption, clientId);
	} catch (e) {
		photoNames.forEach(removePhoto);
		throw e;
	}
	
	if (photoNames.length > 0) announceEntry(entry.id);

	// Check for new achievements
	const newAchievements = checkAndUnlockAchievements(season.id, personId);
	const unlockedDetails = newAchievements.map(key => ACHIEVEMENTS.find(a => a.key === key)).filter(Boolean);
	
	return json({ ...entry, newAchievements: unlockedDetails }, { status: 201 });
};

export const PUT: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'admin');
	if (deny) return deny;

	const parsed = v.safeParse(EntryUpdateSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { id, personId, metricId, entryDate, tags } = parsed.output;
	const normalized = normalizeSingleSportTag(metricId, tags);
	if (!normalized.ok) {
		return json({ error: normalized.error }, { status: 400 });
	}

	const sportTag = isSporting(metricId) && normalized.tags ? resolveSportTag(normalized.tags) : normalized.tags;
	if (isSporting(metricId) && !sportTag) return json({ error: 'This cannot be the name of a sport' }, { status: 400 });

	updateEntry(id, personId, metricId, entryDate, locals.role === 'admin' ? 'admin' : 'tracker', sportTag);
	return json({ success: true });
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'admin', 'participant');
	if (deny) return deny;

	const parsed = v.safeParse(EntryDeleteSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { id, ids, action } = parsed.output;

	if (locals.role === 'participant') {
		const entry = id ? getEntry(id) : undefined;
		if (!entry || ids || action || entry.deleted_at || entry.person_id !== locals.personId || entry.season_id !== getActiveSeason()?.id) {
			return json({ error: 'You can only delete your own entries' }, { status: 403 });
		}
		softDeleteEntry(entry.id, 'tracker', locals.personId);
		return json({ success: true, action: 'deleted' });
	}

	const performedBy = locals.role === 'tracker' ? 'tracker' : 'admin';
	
	// Support undelete action
	if (action === 'undelete') {
		if (ids && Array.isArray(ids)) {
			undeleteEntries(ids, performedBy);
		} else if (id) {
			undeleteEntry(id, performedBy);
		}
		return json({ success: true, action: 'undeleted' });
	}
	
	// Default: soft delete
	if (ids && Array.isArray(ids)) {
		softDeleteEntries(ids, performedBy);
	} else if (id) {
		softDeleteEntry(id, performedBy);
	}
	
	return json({ success: true, action: 'deleted' });
};
