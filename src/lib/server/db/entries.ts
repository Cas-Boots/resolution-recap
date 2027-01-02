import { localDateString } from '#lib/seasonRules.ts';
import { canonicalSportTag, favouriteSports, isListedSport } from '#lib/sports.ts';
import { db } from './connection';
import type { Entry, EntryAudit, EntryWithNames } from './types';

/** What counts; `includeDeleted` gives really everything, also what the group voted out. */
export function getEntriesForSeason(seasonId: number, includeDeleted = false): EntryWithNames[] {
	const sql = `
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ?
		ORDER BY e.entry_date DESC, e.created_at DESC
	`;
	const sqlActive = `
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		ORDER BY e.entry_date DESC, e.created_at DESC
	`;
	return db.prepare(includeDeleted ? sql : sqlActive).all(seasonId) as EntryWithNames[];
}

export function getRecentEntries(seasonId: number, limit = 10): EntryWithNames[] {
	return db.prepare(`
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		ORDER BY e.created_at DESC
		LIMIT ?
	`).all(seasonId, limit) as EntryWithNames[];
}

export function getEntriesForSeasonInRange(seasonId: number, startDate: string, endDate: string): EntryWithNames[] {
	return db.prepare(`
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.entry_date >= ? AND e.entry_date <= ? AND e.deleted_at IS NULL
		ORDER BY e.entry_date DESC, e.created_at DESC
	`).all(seasonId, startDate, endDate) as EntryWithNames[];
}

// Get today's entries for the activity summary
export function getTodayEntries(seasonId: number): EntryWithNames[] {
	const today = localDateString();
	return db.prepare(`
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.entry_date = ? AND e.deleted_at IS NULL
		ORDER BY e.created_at DESC
	`).all(seasonId, today) as EntryWithNames[];
}

// Get entries for a specific person (for expandable details)
export function getEntriesForPerson(seasonId: number, personId: number, limit = 20): EntryWithNames[] {
	return db.prepare(`
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.person_id = ? AND e.deleted_at IS NULL
		ORDER BY e.entry_date DESC, e.created_at DESC
		LIMIT ?
	`).all(seasonId, personId, limit) as EntryWithNames[];
}

/** Per person the sports to offer first, from everybody's logs of this and last year. */
export function getSportTiles(today = localDateString()): (personId: number) => string[] {
	const logs = db.prepare(`
		SELECT e.person_id AS person, e.tags AS tag, e.entry_date AS date
		FROM entries e JOIN metrics m ON m.id = e.metric_id
		WHERE m.name = 'Sporting' COLLATE NOCASE AND e.deleted_at IS NULL AND e.tags IS NOT NULL AND e.entry_date >= ?
	`).all(`${Number(today.slice(0, 4)) - 1}-01-01`) as { person: number; tag: string; date: string }[];
	const counts = new Map<string, number>();
	for (const { tag } of logs) {
		const sport = canonicalSportTag(tag);
		if (sport !== 'other' && isListedSport(sport)) counts.set(sport, (counts.get(sport) ?? 0) + 1);
	}
	const group = [...counts].sort((a, b) => b[1] - a[1]).map(([sport]) => sport);
	return (personId) => favouriteSports(logs.filter((l) => l.person === personId), today, group);
}

export function checkDuplicateEntry(seasonId: number, personId: number, metricId: number, entryDate: string): EntryWithNames | null {
	const existing = db.prepare(`
		SELECT e.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name
		FROM entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.person_id = ? AND e.metric_id = ? AND e.entry_date = ? AND e.deleted_at IS NULL
		LIMIT 1
	`).get(seasonId, personId, metricId, entryDate) as EntryWithNames | undefined;
	return existing || null;
}

/** `byPersonId`: who did it; not set with the reserve PIN, which the table calls "admin" (it has no better word). */
export function logAudit(entryId: number, action: 'create' | 'update' | 'delete' | 'undelete', byPersonId: number | undefined, oldValues?: object, newValues?: object): void {
	db.prepare(`
		INSERT INTO entry_audit (entry_id, action, old_values, new_values, performed_by, performed_by_person_id)
		VALUES (?, ?, ?, ?, ?, ?)
	`).run(
		entryId,
		action,
		oldValues ? JSON.stringify(oldValues) : null,
		newValues ? JSON.stringify(newValues) : null,
		byPersonId === undefined ? 'admin' : 'tracker',
		byPersonId ?? null
	);
}

export function getEntry(id: number): Entry | undefined {
	return db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Entry | undefined;
}

export function getLastEntryDate(seasonId: number, personId: number): string | null {
	return db.prepare('SELECT MAX(entry_date) FROM entries WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL').pluck().get(seasonId, personId) as string | null;
}

export function getEntryByClientId(clientId: string, personId: number): Entry | undefined {
	return db.prepare('SELECT * FROM entries WHERE client_id = ? AND person_id = ?').get(clientId, personId) as Entry | undefined;
}

/** Everything that counts this season, oldest first */
export function getCountedEntries(seasonId: number): { id: number; person_id: number; metric_id: number; entry_date: string; tags: string | null }[] {
	return db.prepare('SELECT id, person_id, metric_id, entry_date, tags FROM counted_entries WHERE season_id = ? ORDER BY entry_date, id').all(seasonId) as {
		id: number;
		person_id: number;
		metric_id: number;
		entry_date: string;
		tags: string | null;
	}[];
}

/** File names, in the order in which they were added */
export function getEntryPhotos(entry: Entry): string[] {
	if (!entry.photo) return [];
	return [entry.photo, ...(db.prepare('SELECT photo FROM entry_photos WHERE entry_id = ? ORDER BY id').pluck().all(entry.id) as string[])];
}

export function addEntryPhoto(entry: Entry, photo: string, byPersonId?: number): void {
	db.transaction(() => {
		if (entry.photo) db.prepare('INSERT INTO entry_photos (entry_id, photo) VALUES (?, ?)').run(entry.id, photo);
		else db.prepare('UPDATE entries SET photo = ?, shared = 1 WHERE id = ?').run(photo, entry.id);
		logAudit(entry.id, 'update', byPersonId, undefined, { photo });
	})();
}

/** Takes one photo off; if it was the first, the next one takes its place. */
export function removeEntryPhoto(entry: Entry, photo: string, byPersonId?: number): void {
	db.transaction(() => {
		const next = getEntryPhotos(entry)[1];
		if (photo === entry.photo) db.prepare('UPDATE entries SET photo = ? WHERE id = ?').run(next ?? null, entry.id);
		db.prepare('DELETE FROM entry_photos WHERE entry_id = ? AND photo = ?').run(entry.id, photo === entry.photo ? next : photo);
		logAudit(entry.id, 'update', byPersonId, { photo });
	})();
}

export interface NewEntry {
	seasonId: number;
	personId: number;
	metricId: number;
	entryDate: string;
	notes?: string;
	tags?: string | null;
	/** File names, see photos.ts */
	photos?: string[];
	/** Who logged it; not set with the reserve PIN */
	byPersonId?: number;
	caption?: string;
	clientId?: string;
}

export function createEntry({ seasonId, personId, metricId, entryDate, notes, tags, photos = [], byPersonId, caption, clientId }: NewEntry): Entry {
	return db.transaction(() => {
		const [photo, ...extra] = photos;
		const { lastInsertRowid: id } = db.prepare(`
			INSERT INTO entries (season_id, person_id, metric_id, entry_date, notes, tags, photo, caption, shared, client_id)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`).run(seasonId, personId, metricId, entryDate, notes || null, tags || null, photo || null, caption || null, photo ? 1 : 0, clientId ?? null);
		for (const name of extra) db.prepare('INSERT INTO entry_photos (entry_id, photo) VALUES (?, ?)').run(id, name);

		logAudit(Number(id), 'create', byPersonId, undefined, {
			season_id: seasonId,
			person_id: personId,
			metric_id: metricId,
			entry_date: entryDate,
			notes: notes || null,
			tags: tags || null,
			photo: photo || null
		});
		return getEntry(Number(id))!;
	})();
}

export function updateEntry(id: number, personId: number, metricId: number, entryDate: string, byPersonId?: number, tags?: string | null): void {
	db.transaction(() => {
		const oldEntry = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Entry;
		if (tags !== undefined) {
			db.prepare('UPDATE entries SET person_id = ?, metric_id = ?, entry_date = ?, tags = ? WHERE id = ?')
				.run(personId, metricId, entryDate, tags, id);
		} else {
			db.prepare('UPDATE entries SET person_id = ?, metric_id = ?, entry_date = ? WHERE id = ?')
				.run(personId, metricId, entryDate, id);
		}
		if (metricId !== oldEntry.metric_id || (tags !== undefined && tags !== oldEntry.tags)) {
			// The votes were about another sport
			db.prepare('DELETE FROM entry_votes WHERE entry_id = ?').run(id);
			db.prepare('UPDATE entries SET proof_status = NULL WHERE id = ?').run(id);
		}
		logAudit(id, 'update', byPersonId, {
			person_id: oldEntry.person_id,
			metric_id: oldEntry.metric_id,
			entry_date: oldEntry.entry_date,
			tags: oldEntry.tags ?? null
		}, {
			person_id: personId,
			metric_id: metricId,
			entry_date: entryDate,
			tags: tags !== undefined ? tags : oldEntry.tags ?? null
		});
	})();
}

const auditValues = ({ person_id, metric_id, entry_date, notes }: Entry) => ({ person_id, metric_id, entry_date, notes });

/** Ids that don't exist are skipped. */
export function softDeleteEntries(ids: number[], byPersonId?: number): void {
	db.transaction(() => {
		for (const entry of ids.map(getEntry)) {
			if (!entry) continue;
			db.prepare(`UPDATE entries SET deleted_at = datetime('now') WHERE id = ?`).run(entry.id);
			logAudit(entry.id, 'delete', byPersonId, auditValues(entry));
		}
	})();
}

/** Somebody may bring back what they deleted, not what a manager took away. */
export function deletedByPerson(entryId: number, personId: number): boolean {
	const by = db.prepare(`SELECT performed_by_person_id FROM entry_audit WHERE entry_id = ? AND action = 'delete' ORDER BY id DESC LIMIT 1`).pluck().get(entryId);
	return by === personId;
}

export function undeleteEntries(ids: number[], byPersonId?: number): void {
	db.transaction(() => {
		for (const entry of ids.map(getEntry)) {
			if (!entry) continue;
			db.prepare('UPDATE entries SET deleted_at = NULL WHERE id = ?').run(entry.id);
			logAudit(entry.id, 'undelete', byPersonId, undefined, auditValues(entry));
		}
	})();
}

// Get all audit logs for admin view
export function getAllAuditLogs(limit = 100): (EntryAudit & { person_name: string; metric_name: string })[] {
	return db.prepare(`
		SELECT ea.*, p.name as person_name, m.name as metric_name
		FROM entry_audit ea
		JOIN entries e ON ea.entry_id = e.id
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		ORDER BY ea.performed_at DESC
		LIMIT ?
	`).all(limit) as (EntryAudit & { person_name: string; metric_name: string })[];
}
