import type { Database as DatabaseType } from 'better-sqlite3';
import type { Entry } from './types';

function hasColumn(database: DatabaseType, table: string, column: string): boolean {
	const cols = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
	return cols.some(c => c.name === column);
}

/**
 * Version 1: everything from before versions were kept. It brings a database of any age up to date, so
 * it checks what is there already. Don't change it any more: later changes are in migrations.ts.
 */
export function createSchema(database: DatabaseType) {
	database.exec(`
	CREATE TABLE IF NOT EXISTS seasons (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		year INTEGER NOT NULL UNIQUE,
		name TEXT NOT NULL,
		is_active INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE IF NOT EXISTS people (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		emoji TEXT NOT NULL DEFAULT '👤',
		is_active INTEGER NOT NULL DEFAULT 1,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE IF NOT EXISTS metrics (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		is_active INTEGER NOT NULL DEFAULT 1,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE IF NOT EXISTS entries (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		season_id INTEGER NOT NULL,
		person_id INTEGER NOT NULL,
		metric_id INTEGER NOT NULL,
		entry_date TEXT NOT NULL,
		notes TEXT,
		deleted_at TEXT DEFAULT NULL,
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		FOREIGN KEY (season_id) REFERENCES seasons(id),
		FOREIGN KEY (person_id) REFERENCES people(id),
		FOREIGN KEY (metric_id) REFERENCES metrics(id)
	);

	-- Audit log table: append-only, never delete from this
	CREATE TABLE IF NOT EXISTS entry_audit (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		entry_id INTEGER NOT NULL,
		action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'undelete')),
		old_values TEXT,
		new_values TEXT,
		performed_by TEXT NOT NULL CHECK (performed_by IN ('tracker', 'admin')),
		performed_at TEXT NOT NULL DEFAULT (datetime('now')),
		FOREIGN KEY (entry_id) REFERENCES entries(id)
	);

	-- Settings table for configurable values like PINs
	CREATE TABLE IF NOT EXISTS settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL,
		updated_at TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE INDEX IF NOT EXISTS idx_entries_season ON entries(season_id);
	CREATE INDEX IF NOT EXISTS idx_entries_person ON entries(person_id);
	CREATE INDEX IF NOT EXISTS idx_entries_metric ON entries(metric_id);
	CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(entry_date);
	CREATE INDEX IF NOT EXISTS idx_entries_season_person ON entries(season_id, person_id);
	CREATE INDEX IF NOT EXISTS idx_entry_audit_entry ON entry_audit(entry_id);
`);

	// Migrations: add columns to existing tables
	if (!hasColumn(database, 'entries', 'deleted_at')) {
		database.exec(`ALTER TABLE entries ADD COLUMN deleted_at TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'entries', 'tags')) {
		database.exec(`ALTER TABLE entries ADD COLUMN tags TEXT DEFAULT NULL`);
	}
	database.exec(`CREATE INDEX IF NOT EXISTS idx_entries_deleted ON entries(deleted_at)`);
	if (!hasColumn(database, 'entries', 'photo')) {
		// File name of the photo proof, see photos.ts
		database.exec(`ALTER TABLE entries ADD COLUMN photo TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'entries', 'proof_status')) {
		// Does it count? NULL = yes, 'rejected' = voted out by the group, 'ok' = a manager decided that it counts
		database.exec(`ALTER TABLE entries ADD COLUMN proof_status TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'entries', 'proof_note')) {
		database.exec(`ALTER TABLE entries ADD COLUMN proof_note TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'entries', 'caption')) {
		database.exec(`ALTER TABLE entries ADD COLUMN caption TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'entries', 'shared')) {
		database.exec(`ALTER TABLE entries ADD COLUMN shared INTEGER NOT NULL DEFAULT 0`);
	}
	if (!hasColumn(database, 'entries', 'client_id')) {
		// Made by the phone, so an entry that is sent twice over a bad connection is stored once
		database.exec(`ALTER TABLE entries ADD COLUMN client_id TEXT DEFAULT NULL`);
	}
	database.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_entries_client ON entries(client_id)`);
	if (!database.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'entry_votes'`).get()) {
		// Until the group could vote, the tracker used this to ask for a new photo and such an entry still counted
		database.exec(`UPDATE entries SET proof_status = NULL, proof_note = NULL WHERE proof_status IS NOT NULL`);
	}
	// No foreign keys: an import replaces people and entries one by one, which would empty these tables
	database.exec(`
		CREATE TABLE IF NOT EXISTS feed_reactions (
			entry_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			emoji TEXT NOT NULL,
			PRIMARY KEY (entry_id, person_id)
		);
		CREATE TABLE IF NOT EXISTS feed_replies (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			entry_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			text TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
		CREATE TABLE IF NOT EXISTS feed_views (
			entry_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			PRIMARY KEY (entry_id, person_id)
		);
		-- Everybody who thinks this entry should not count
		CREATE TABLE IF NOT EXISTS entry_votes (
			entry_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			PRIMARY KEY (entry_id, person_id)
		);
		-- The second photo and further; the first one is entries.photo
		CREATE TABLE IF NOT EXISTS entry_photos (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			entry_id INTEGER NOT NULL,
			photo TEXT NOT NULL
		);
		CREATE INDEX IF NOT EXISTS idx_entry_photos_entry ON entry_photos(entry_id);
		-- Photos of a moment such as New Year's Eve, apart from any entry. Without a person it was made with the reserve PIN.
		CREATE TABLE IF NOT EXISTS photo_sets (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			season_id INTEGER NOT NULL,
			person_id INTEGER,
			title TEXT NOT NULL,
			text TEXT,
			taken_on TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
		-- client_id is made by the phone, so a photo that is sent twice is stored once
		CREATE TABLE IF NOT EXISTS set_photos (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			set_id INTEGER NOT NULL,
			person_id INTEGER,
			photo TEXT NOT NULL,
			client_id TEXT UNIQUE
		);
		CREATE INDEX IF NOT EXISTS idx_set_photos_set ON set_photos(set_id);
		-- Every total, streak and ranking reads from this
		CREATE VIEW IF NOT EXISTS counted_entries AS
			SELECT * FROM entries WHERE deleted_at IS NULL AND proof_status IS NOT 'rejected';
		CREATE TABLE IF NOT EXISTS push_subscriptions (
			endpoint TEXT PRIMARY KEY,
			person_id INTEGER,
			p256dh TEXT NOT NULL,
			auth TEXT NOT NULL,
			locale TEXT NOT NULL DEFAULT 'nl',
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
		CREATE TABLE IF NOT EXISTS photo_backups (
			name TEXT PRIMARY KEY,
			removed INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS reminders_sent (
			person_id INTEGER NOT NULL,
			key TEXT NOT NULL,
			sent_on TEXT NOT NULL,
			PRIMARY KEY (person_id, key)
		);
	`);
	for (const kind of ['photos', 'reminders']) {
		// What this phone wants to hear about
		if (!hasColumn(database, 'push_subscriptions', kind)) database.exec(`ALTER TABLE push_subscriptions ADD COLUMN ${kind} INTEGER NOT NULL DEFAULT 1`);
	}

	database.exec(`
		CREATE TABLE IF NOT EXISTS entry_audit (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			entry_id INTEGER NOT NULL,
			action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'undelete')),
			old_values TEXT,
			new_values TEXT,
			performed_by TEXT NOT NULL CHECK (performed_by IN ('tracker', 'admin')),
			performed_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (entry_id) REFERENCES entries(id)
		);
		CREATE INDEX IF NOT EXISTS idx_entry_audit_entry ON entry_audit(entry_id);
	`);
	if (!hasColumn(database, 'entry_audit', 'performed_by_person_id')) {
		// Set when a participant did it themselves (performed_by is then 'tracker', its CHECK allows no other value)
		database.exec(`ALTER TABLE entry_audit ADD COLUMN performed_by_person_id INTEGER DEFAULT NULL`);
	}

	database.exec(`
		CREATE TABLE IF NOT EXISTS settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL,
			updated_at TEXT NOT NULL DEFAULT (datetime('now'))
		)
	`);

	if (!hasColumn(database, 'people', 'photo')) {
		// File name of the profile photo, see photos.ts
		database.exec(`ALTER TABLE people ADD COLUMN photo TEXT DEFAULT NULL`);
	}
	if (!hasColumn(database, 'people', 'emoji')) {
		database.exec(`ALTER TABLE people ADD COLUMN emoji TEXT NOT NULL DEFAULT '👤'`);
		const defaultEmojis: Record<string, string> = {
			'Cas': '🎯', 'Joris': '🦁', 'Eva': '🌸', 'Rik': '🎸', 'Liz': '✨', 'Bastiaan': '🚀'
		};
		const updateEmoji = database.prepare('UPDATE people SET emoji = ? WHERE name = ?');
		for (const [name, emoji] of Object.entries(defaultEmojis)) {
			updateEmoji.run(emoji, name);
		}
	}

	if (!hasColumn(database, 'metrics', 'emoji')) {
		database.exec(`ALTER TABLE metrics ADD COLUMN emoji TEXT NOT NULL DEFAULT '📊'`);
		const defaultMetricEmojis: Record<string, string> = { 'sporting': '🏃', 'cakes eaten': '🎂' };
		const updateMetricEmoji = database.prepare('UPDATE metrics SET emoji = ? WHERE LOWER(name) = LOWER(?)');
		for (const [name, emoji] of Object.entries(defaultMetricEmojis)) {
			updateMetricEmoji.run(emoji, name);
		}
	}

	if (!hasColumn(database, 'metrics', 'name_nl')) {
		database.exec(`ALTER TABLE metrics ADD COLUMN name_nl TEXT DEFAULT NULL`);
		const defaultMetricTranslations: Record<string, string> = {
			'sporting': 'Gesport', 'cakes eaten': 'Taart gegeten'
		};
		const updateMetricNameNl = database.prepare('UPDATE metrics SET name_nl = ? WHERE LOWER(name) = LOWER(?)');
		for (const [name, nameNl] of Object.entries(defaultMetricTranslations)) {
			updateMetricNameNl.run(nameNl, name);
		}
	}

	database.exec(`
		CREATE TABLE IF NOT EXISTS goals (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			season_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			metric_id INTEGER NOT NULL,
			target INTEGER NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (season_id) REFERENCES seasons(id),
			FOREIGN KEY (person_id) REFERENCES people(id),
			FOREIGN KEY (metric_id) REFERENCES metrics(id),
			UNIQUE(season_id, person_id, metric_id)
		);
		CREATE INDEX IF NOT EXISTS idx_goals_season ON goals(season_id);
	`);

	database.exec(`
		CREATE TABLE IF NOT EXISTS achievements (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			season_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			achievement_key TEXT NOT NULL,
			unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (season_id) REFERENCES seasons(id),
			FOREIGN KEY (person_id) REFERENCES people(id),
			UNIQUE(season_id, person_id, achievement_key)
		);
		CREATE INDEX IF NOT EXISTS idx_achievements_person ON achievements(person_id);
	`);

	// Sports people typed in themselves. `value` is the tag on the entries.
	database.exec(`
		CREATE TABLE IF NOT EXISTS custom_sports (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			value TEXT NOT NULL UNIQUE,
			name TEXT NOT NULL,
			emoji TEXT,
			status TEXT NOT NULL DEFAULT 'new',
			merged_into TEXT,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
	`);

	database.exec(`
		CREATE TABLE IF NOT EXISTS countries_visited (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			season_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			country_code TEXT NOT NULL,
			country_name TEXT NOT NULL,
			visited_at TEXT NOT NULL DEFAULT (datetime('now')),
			FOREIGN KEY (season_id) REFERENCES seasons(id),
			FOREIGN KEY (person_id) REFERENCES people(id),
			UNIQUE(season_id, person_id, country_code)
		);
		CREATE INDEX IF NOT EXISTS idx_countries_visited_person ON countries_visited(person_id);
		CREATE INDEX IF NOT EXISTS idx_countries_visited_season ON countries_visited(season_id);
	`);

	// Board games, see the section below. No foreign keys to people, for the same reason as the feed tables.
	database.exec(`
		CREATE TABLE IF NOT EXISTS board_games (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);
		-- Every name a game is known by. The key (see gameKey) makes sure a name belongs to one game only.
		CREATE TABLE IF NOT EXISTS board_game_names (
			key TEXT PRIMARY KEY,
			game_id INTEGER NOT NULL,
			name TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS board_game_plays (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			game_id INTEGER NOT NULL,
			played_on TEXT NOT NULL,
			times INTEGER NOT NULL DEFAULT 1,
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			deleted_at TEXT DEFAULT NULL
		);
		CREATE TABLE IF NOT EXISTS board_game_players (
			play_id INTEGER NOT NULL,
			person_id INTEGER NOT NULL,
			PRIMARY KEY (play_id, person_id)
		);
		-- WhatsApp messages that were dealt with, as a hash: the text itself is not kept
		CREATE TABLE IF NOT EXISTS board_game_messages (
			key TEXT PRIMARY KEY
		);
		-- Games that look alike but are not the same, a < b
		CREATE TABLE IF NOT EXISTS board_game_distinct (
			a INTEGER NOT NULL,
			b INTEGER NOT NULL,
			PRIMARY KEY (a, b)
		);
	`);

	// Migration: split legacy sporting entries with multiple activity tags into separate entries
	splitLegacySportEntries(database);
}

function parseEntryTags(rawTags: string | null): string[] {
	if (!rawTags) return [];
	const trimmed = rawTags.trim();
	if (!trimmed) return [];

	try {
		const parsed = JSON.parse(trimmed);
		if (Array.isArray(parsed)) {
			return Array.from(new Set(parsed.map((value) => String(value).trim()).filter(Boolean)));
		}
	} catch {
		// fallback to comma-separated parsing
	}

	return Array.from(new Set(trimmed.split(',').map((value) => value.trim()).filter(Boolean)));
}

/** Long ago one entry could have several sports. Old backups still do. */
export function splitLegacySportEntries(database: DatabaseType): void {
	const rows = database.prepare(`
		SELECT e.id, e.season_id, e.person_id, e.metric_id, e.entry_date, e.notes, e.tags, e.deleted_at, e.created_at
		FROM entries e
		JOIN metrics m ON m.id = e.metric_id
		WHERE LOWER(m.name) = 'sporting' AND e.tags IS NOT NULL AND TRIM(e.tags) != ''
	`).all() as Entry[];

	if (rows.length === 0) return;

	const updateEntryTags = database.prepare('UPDATE entries SET tags = ? WHERE id = ?');
	const insertEntry = database.prepare(`
		INSERT INTO entries (season_id, person_id, metric_id, entry_date, notes, tags, deleted_at, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`);

	const migrate = database.transaction((entries: Entry[]) => {
		let splitEntriesCreated = 0;
		for (const entry of entries) {
			const tags = parseEntryTags(entry.tags);
			if (tags.length <= 1) continue;

			updateEntryTags.run(tags[0], entry.id);
			for (const tag of tags.slice(1)) {
				insertEntry.run(
					entry.season_id,
					entry.person_id,
					entry.metric_id,
					entry.entry_date,
					entry.notes,
					tag,
					entry.deleted_at,
					entry.created_at
				);
				splitEntriesCreated += 1;
			}
		}

		return splitEntriesCreated;
	});

	const created = migrate(rows);
	if (created > 0) {
		console.log(`🔧 Normalized legacy sporting entries: created ${created} split entries`);
	}
}
