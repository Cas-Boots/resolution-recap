import { translations } from '#lib/i18n.ts';
import { LEGACY_SPORT_DISPLAY, SPORTS, allSports, canonicalSportTag, findSport, parseSportName, type CustomSport } from '#lib/sports.ts';
import { db } from './connection';
import { loadCustomSports } from './customSportsCache';
import { logAudit } from './entries';

/** Custom sports for the browser, also the new ones: everybody sees them in the feed and can vote on them. */
export function getCustomSports(): CustomSport[] {
	return db.prepare(`
		SELECT value, name, emoji, status FROM custom_sports WHERE status IN ('approved', 'new') ORDER BY name
	`).all() as CustomSport[];
}

/** The tag to store for a sport as it was chosen or typed; adds it when it is new. Null when it cannot be a sport. */
export function resolveSportTag(raw: string): string | null {
	const tag = canonicalSportTag(raw);
	if (findSport(tag) || LEGACY_SPORT_DISPLAY[tag]) return tag;

	// "Hardlopen" is not new, it is the Dutch name of a sport we already have
	const known = SPORTS.find((s) => [translations.nl, translations.en].some((t) => t.sports[s.translationKey].toLowerCase() === tag));
	if (known) return known.value;
	const renamed = allSports().find((s) => s.englishLabel.toLowerCase() === tag);
	if (renamed) return renamed.value;

	const name = parseSportName(raw);
	if (!name) return null;
	const value = name.toLowerCase();
	const merged = db.prepare(`SELECT merged_into FROM custom_sports WHERE value = ? AND status = 'merged'`).get(value) as { merged_into: string } | undefined;
	if (merged) return merged.merged_into;
	db.prepare('INSERT OR IGNORE INTO custom_sports (value, name) VALUES (?, ?)').run(value, name);
	loadCustomSports(db);
	return value;
}

export interface CustomSportUse extends CustomSport {
	id: number;
	count: number;
	people: string | null;
	last_date: string | null;
}

/** All custom sports with who used them, new ones first. New ones without entries (undone) are left out. */
export function getCustomSportsWithUse(): CustomSportUse[] {
	return db.prepare(`
		SELECT c.id, c.value, c.name, c.emoji, c.status, COUNT(e.id) AS count, group_concat(DISTINCT p.name) AS people, MAX(e.entry_date) AS last_date
		FROM custom_sports c
		LEFT JOIN entries e ON lower(e.tags) = c.value AND e.deleted_at IS NULL
		LEFT JOIN people p ON p.id = e.person_id
		WHERE c.status != 'merged'
		GROUP BY c.id
		HAVING c.status = 'approved' OR count > 0
		ORDER BY c.status = 'approved', c.name
	`).all() as CustomSportUse[];
}

export function approveCustomSport(id: number, name: string, emoji: string): boolean {
	const changed = db.prepare(`UPDATE custom_sports SET name = ?, emoji = ?, status = 'approved' WHERE id = ? AND status != 'merged'`).run(name, emoji, id).changes;
	loadCustomSports(db);
	return changed > 0;
}

/** Moves all entries of a custom sport to another sport. Typing the old name again leads there as well. */
export function mergeCustomSport(id: number, into: string, byPersonId?: number): boolean {
	const sport = db.prepare(`SELECT value FROM custom_sports WHERE id = ? AND status != 'merged'`).get(id) as { value: string } | undefined;
	if (!sport || sport.value === into) return false;
	db.transaction(() => {
		const entries = db.prepare('SELECT id, tags FROM entries WHERE lower(tags) = ?').all(sport.value) as { id: number; tags: string }[];
		for (const entry of entries) {
			db.prepare('UPDATE entries SET tags = ? WHERE id = ?').run(into, entry.id);
			logAudit(entry.id, 'update', byPersonId, { tags: entry.tags }, { tags: into });
		}
		db.prepare(`UPDATE custom_sports SET merged_into = ? WHERE merged_into = ?`).run(into, sport.value);
		db.prepare(`UPDATE custom_sports SET status = 'merged', merged_into = ? WHERE id = ?`).run(into, id);
	})();
	loadCustomSports(db);
	return true;
}
