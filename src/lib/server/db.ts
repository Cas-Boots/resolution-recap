import { translations } from '$lib/i18n';
import { groupBy } from '$lib/groupBy';
import { FEED_DAYS, VOTES_NEEDED } from '$lib/feed';
import { findCatalogueGame, gameKey } from '$lib/boardGames';
import { allSports, SPORTS, SPORT_ALIASES, LEGACY_SPORT_DISPLAY, canonicalSportTag, favouriteSports, findSport, isListedSport, parseSportName, setCustomSports, type CustomSport } from '$lib/sports';
import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { createHash, scryptSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { daysInYear, localDateString, seasonDayOfYear } from '$lib/seasonRules';
import { forecastTotal } from '$lib/forecast';

// Check if we're in build phase - don't initialize DB during build
// Only check npm_lifecycle_event which is set during npm run build
const isBuildPhase = process.env.npm_lifecycle_event === 'build';

// Lazy database initialization - only create when first accessed at runtime
let _db: DatabaseType | null = null;
let _initError: Error | null = null;

function getDb(): DatabaseType {
	if (_initError) throw _initError;
	if (_db) return _db;
	
	if (isBuildPhase) {
		_initError = new Error('Database should not be accessed during build phase');
		throw _initError;
	}

	try {
		const dbPath = process.env.DB_PATH || './data/resolution-recap.db';
		console.log('🗄️  Initializing database at:', dbPath);
		
		const dbDir = path.dirname(dbPath);
		if (!fs.existsSync(dbDir)) {
			console.log('📁 Creating data directory:', dbDir);
			fs.mkdirSync(dbDir, { recursive: true });
		}

		_db = new Database(dbPath);

		// Enable WAL mode for better concurrent access
		_db.pragma('journal_mode = WAL');
		_db.pragma('foreign_keys = ON');
		_db.pragma('synchronous = NORMAL');
		_db.pragma('busy_timeout = 5000');

		// Initialize schema
		initializeSchema(_db);
		
		// Seed data if needed
		seedDatabase(_db, dbPath);
		startSeason2027(_db);
		assignBoardGameKeeper(_db);
		// Somebody may have typed a sport that is on the fixed list by now; its entries already have the right tag
		const forget = _db.prepare('DELETE FROM custom_sports WHERE value = ?');
		for (const sport of SPORTS) forget.run(sport.value);
		loadCustomSports(_db);
		
		console.log('✅ Database initialized successfully');

		return _db;
	} catch (error) {
		console.error('❌ Database initialization failed:', error);
		_initError = error as Error;
		throw error;
	}
}

// Export a proxy that lazily initializes the database
export const db = new Proxy({} as DatabaseType, {
	get(_, prop) {
		const database = getDb();
		const value = (database as any)[prop];
		if (typeof value === 'function') {
			return value.bind(database);
		}
		return value;
	}
});

function hasColumn(database: DatabaseType, table: string, column: string): boolean {
	const cols = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
	return cols.some(c => c.name === column);
}

function initializeSchema(database: DatabaseType) {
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
		// Does it count? NULL = yes, 'rejected' = voted out by the group, 'ok' = the tracker decided that it counts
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
		-- Photos of a moment such as New Year's Eve, apart from any entry. Without a person the tracker made it.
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
	normalizeLegacySportEntries(database);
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

function normalizeLegacySportEntries(database: DatabaseType): void {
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

// Achievement definitions
export interface AchievementDef {
	key: string;
	name: string;
	emoji: string;
	description: string;
	rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

export const ACHIEVEMENTS: AchievementDef[] = [
	// Entry milestones
	{ key: 'first_entry', name: 'First Steps', emoji: '👣', description: 'Log your first entry', rarity: 'common' },
	{ key: 'entries_10', name: 'Getting Started', emoji: '🌱', description: 'Log 10 entries', rarity: 'common' },
	{ key: 'entries_25', name: 'Quarter Century', emoji: '🎯', description: 'Log 25 entries', rarity: 'common' },
	{ key: 'entries_50', name: 'Half Century', emoji: '⭐', description: 'Log 50 entries', rarity: 'rare' },
	{ key: 'entries_100', name: 'Century Club', emoji: '💯', description: 'Log 100 entries', rarity: 'epic' },
	{ key: 'entries_200', name: 'Double Century', emoji: '🏆', description: 'Log 200 entries', rarity: 'legendary' },
	
	// Streak achievements
	{ key: 'streak_3d', name: 'Hat Trick', emoji: '🎩', description: '3-day streak', rarity: 'common' },
	{ key: 'streak_7d', name: 'Week Warrior', emoji: '⚔️', description: '7-day streak', rarity: 'rare' },
	{ key: 'streak_14d', name: 'Fortnight Fighter', emoji: '🛡️', description: '14-day streak', rarity: 'epic' },
	{ key: 'streak_30d', name: 'Month Master', emoji: '👑', description: '30-day streak', rarity: 'legendary' },
	
	// Weekly streaks
	{ key: 'weekly_4', name: 'Monthly Regular', emoji: '📅', description: '4 consecutive weeks', rarity: 'common' },
	{ key: 'weekly_8', name: 'Two Month Streak', emoji: '🔥', description: '8 consecutive weeks', rarity: 'rare' },
	{ key: 'weekly_12', name: 'Quarter Champion', emoji: '🏅', description: '12 consecutive weeks', rarity: 'epic' },
	
	// Special achievements
	{ key: 'early_bird', name: 'Early Bird', emoji: '🐦', description: 'Log entries in January', rarity: 'common' },
	{ key: 'consistency_king', name: 'Consistency King', emoji: '🤴', description: 'Log entries every month', rarity: 'legendary' },
	{ key: 'weekend_warrior', name: 'Weekend Warrior', emoji: '🦸', description: 'Most entries on weekends', rarity: 'rare' },
	{ key: 'goal_crusher', name: 'Goal Crusher', emoji: '💪', description: 'Exceed a goal by 50%', rarity: 'epic' },
	{ key: 'perfectionist', name: 'Perfectionist', emoji: '✨', description: 'Hit a goal exactly', rarity: 'rare' },
	{ key: 'all_rounder', name: 'All Rounder', emoji: '🎭', description: 'Log entries for all metrics', rarity: 'common' }
];

// Settings helper functions (defined early so seedDatabase can use them)
export function getSetting(key: string): string | null {
	const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
	return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
	db.prepare(`
		INSERT INTO settings (key, value, updated_at) 
		VALUES (?, ?, datetime('now'))
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
	`).run(key, value);
}

// Seed data if tables are empty
function seedDatabase(database: DatabaseType, dbPath: string) {
	const seasonCount = database.prepare('SELECT COUNT(*) as count FROM seasons').get() as { count: number };
	const entriesCount = database.prepare('SELECT COUNT(*) as count FROM entries').get() as { count: number };
	
	// Warn if database appears to be freshly created in production
	const isProduction = process.env.NODE_ENV === 'production';
	if (isProduction && seasonCount.count === 0 && entriesCount.count === 0) {
		console.warn('⚠️  WARNING: Database is empty in production!');
		console.warn('📦 Seeding database with initial data...');
		console.warn('⚠️  This might indicate that the volume was not mounted correctly.');
		console.warn('⚠️  Check that /app/data is mounted to a persistent volume.');
		console.warn('⚠️  DB_PATH:', dbPath);
	}
	
	if (seasonCount.count === 0) {
		console.log('📦 Seeding database with initial data...');
		database.prepare(`
			INSERT INTO seasons (year, name, is_active) VALUES (2027, 'Season 2027', 1)
		`).run();
	}

	const peopleCount = database.prepare('SELECT COUNT(*) as count FROM people').get() as { count: number };
	
	if (peopleCount.count === 0) {
		const insertPerson = database.prepare('INSERT INTO people (name, emoji) VALUES (?, ?)');
		const friends: [string, string][] = [
			['Cas', '🎯'],
			['Joris', '🦁'],
			['Eva', '🌸'],
			['Rik', '🎸'],
			['Liz', '✨'],
			['Bastiaan', '🚀']
		];
		for (const [name, emoji] of friends) {
			insertPerson.run(name, emoji);
		}
	}

	const metricsCount = database.prepare('SELECT COUNT(*) as count FROM metrics').get() as { count: number };
	
	if (metricsCount.count === 0) {
		const insertMetric = database.prepare('INSERT INTO metrics (name) VALUES (?)');
		const metrics = ['Sporting', 'Cakes Eaten'];
		for (const name of metrics) {
			insertMetric.run(name);
		}
	}

	// Initialize PINs from environment if not set in database (hashed)
	const upsertPin = database.prepare(`
		INSERT INTO settings (key, value, updated_at)
		VALUES (?, ?, datetime('now'))
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
	`);
	const trackerPinRow = database.prepare('SELECT value FROM settings WHERE key = ?').get('tracker_pin') as { value: string } | undefined;
	if (!trackerPinRow && process.env.TRACKER_PIN) {
		upsertPin.run('tracker_pin', hashPin(process.env.TRACKER_PIN));
	} else if (trackerPinRow && !isHashedPin(trackerPinRow.value)) {
		// Upgrade existing plaintext PIN on startup
		upsertPin.run('tracker_pin', hashPin(trackerPinRow.value));
	}
	const adminPinRow = database.prepare('SELECT value FROM settings WHERE key = ?').get('admin_pin') as { value: string } | undefined;
	if (!adminPinRow && process.env.ADMIN_PIN) {
		upsertPin.run('admin_pin', hashPin(process.env.ADMIN_PIN));
	} else if (adminPinRow && !isHashedPin(adminPinRow.value)) {
		upsertPin.run('admin_pin', hashPin(adminPinRow.value));
	}
}

// One-time switch to season 2027. Runs once, so an admin can still activate another season afterwards.
function startSeason2027(database: DatabaseType) {
	const flag = 'season_2027_started';
	if (database.prepare('SELECT 1 FROM settings WHERE key = ?').get(flag)) return;

	database.transaction(() => {
		database.prepare(`INSERT OR IGNORE INTO seasons (year, name) VALUES (2027, 'Season 2027')`).run();
		const active = database.prepare('SELECT year FROM seasons WHERE is_active = 1').get() as { year: number } | undefined;
		if (!active || active.year < 2027) {
			database.prepare('UPDATE seasons SET is_active = (year = 2027)').run();
			console.log('🎉 Season 2027 is now active');
		}
		database.prepare(`INSERT INTO settings (key, value) VALUES (?, '1')`).run(flag);
	})();
}

// Board games: kept by one person, for the quiz. Nobody else gets to see them.

const BOARD_GAME_KEEPER = 'board_game_keeper';
const BOARD_GAME_TABLES = [
	['board_games', ['id', 'name', 'created_at']],
	['board_game_names', ['key', 'game_id', 'name']],
	['board_game_plays', ['id', 'game_id', 'played_on', 'times', 'created_at', 'deleted_at']],
	['board_game_players', ['play_id', 'person_id']],
	['board_game_messages', ['key']],
	['board_game_distinct', ['a', 'b']]
] as const;

// Rik makes the next quiz. Stored by id, so it stays his when somebody is renamed.
function assignBoardGameKeeper(database: DatabaseType) {
	database.prepare(`
		INSERT OR IGNORE INTO settings (key, value)
		SELECT ?, CAST(id AS TEXT) FROM people WHERE lower(name) = 'rik' AND is_active = 1 ORDER BY id LIMIT 1
	`).run(BOARD_GAME_KEEPER);
}

export function getBoardGameKeeperId(): number | null {
	return Number(getSetting(BOARD_GAME_KEEPER)) || null;
}

export function isBoardGameKeeper(locals: { role?: string; personId?: number }): boolean {
	return locals.role === 'participant' && locals.personId !== undefined && locals.personId === getBoardGameKeeperId();
}

export interface BoardGame {
	id: number;
	name: string;
	/** Every name that leads to this game */
	names: string[];
}

export interface BoardGamePlay {
	id: number;
	gameId: number;
	date: string;
	times: number;
	people: number[];
}

export function getBoardGames(): BoardGame[] {
	const names = db.prepare('SELECT game_id, name FROM board_game_names').all() as { game_id: number; name: string }[];
	const byGame = Map.groupBy(names, (n) => n.game_id);
	return (db.prepare('SELECT id, name FROM board_games').all() as { id: number; name: string }[])
		.map((g) => ({ ...g, names: (byGame.get(g.id) ?? []).map((n) => n.name) }));
}

/** All plays, newest first. */
export function getBoardGamePlays(): BoardGamePlay[] {
	const players = db.prepare('SELECT play_id, person_id FROM board_game_players').all() as { play_id: number; person_id: number }[];
	const byPlay = Map.groupBy(players, (p) => p.play_id);
	return (db.prepare('SELECT id, game_id AS gameId, played_on AS date, times FROM board_game_plays WHERE deleted_at IS NULL ORDER BY played_on DESC, id DESC').all() as Omit<BoardGamePlay, 'people'>[])
		.map((p) => ({ ...p, people: (byPlay.get(p.id) ?? []).map((row) => row.person_id) }));
}

function findBoardGameId(key: string): number | undefined {
	return (db.prepare('SELECT game_id FROM board_game_names WHERE key = ?').get(key) as { game_id: number } | undefined)?.game_id;
}

/** The game with this name, under whatever name it is known; adds it when it is new. */
function resolveBoardGame(name: string): number {
	const key = gameKey(name);
	const known = findCatalogueGame(key);
	const names = known ? known.names : [name];
	for (const k of [key, ...names.map(gameKey)]) {
		const id = findBoardGameId(k);
		if (id) return id;
	}
	const id = Number(db.prepare('INSERT INTO board_games (name) VALUES (?)').run(names[0]).lastInsertRowid);
	for (const n of names) db.prepare('INSERT OR IGNORE INTO board_game_names (key, game_id, name) VALUES (?, ?, ?)').run(gameKey(n), id, n);
	return id;
}

// A game no play was ever saved under (after a correction) was a mistake. Deleted plays keep theirs, for undo.
function removeUnplayedBoardGames(): void {
	db.exec(`
		DELETE FROM board_games WHERE id NOT IN (SELECT game_id FROM board_game_plays);
		DELETE FROM board_game_names WHERE game_id NOT IN (SELECT id FROM board_games);
	`);
}

function setBoardGamePlayers(playId: number, people: number[]): void {
	db.prepare('DELETE FROM board_game_players WHERE play_id = ?').run(playId);
	const insert = db.prepare('INSERT OR IGNORE INTO board_game_players (play_id, person_id) VALUES (?, ?)');
	for (const person of people) insert.run(playId, person);
}

/** Gives the ids of the new plays. `message` is the WhatsApp message they came from, or a random key; nothing is added for one that was done before. */
export function addBoardGamePlays(date: string, people: number[], games: { name: string; times: number }[], message: string): number[] {
	return db.transaction(() => {
		if (!setBoardGameMessage(message, true)) return [];
		return games.map((game) => {
			const play = db.prepare('INSERT INTO board_game_plays (game_id, played_on, times) VALUES (?, ?, ?)').run(resolveBoardGame(game.name), date, game.times);
			const id = Number(play.lastInsertRowid);
			setBoardGamePlayers(id, people);
			return id;
		});
	})();
}

export function updateBoardGamePlay(id: number, date: string, people: number[], game: { name: string; times: number }): boolean {
	return db.transaction(() => {
		if (!db.prepare('SELECT 1 FROM board_game_plays WHERE id = ? AND deleted_at IS NULL').get(id)) return false;
		db.prepare('UPDATE board_game_plays SET game_id = ?, played_on = ?, times = ? WHERE id = ?').run(resolveBoardGame(game.name), date, game.times, id);
		setBoardGamePlayers(id, people);
		removeUnplayedBoardGames();
		return true;
	})();
}

/** Deletes plays, or brings them back. */
export function setBoardGamePlaysDeleted(ids: number[], deleted: boolean): boolean {
	const update = db.prepare(`UPDATE board_game_plays SET deleted_at = ${deleted ? "datetime('now')" : 'NULL'} WHERE id = ?`);
	return db.transaction(() => ids.map((id) => update.run(id).changes).every((changes) => changes > 0))();
}

export function getBoardGameMessages(): string[] {
	return db.prepare('SELECT key FROM board_game_messages').pluck().all() as string[];
}

export function setBoardGameMessage(key: string, done: boolean): boolean {
	return db.prepare(done ? 'INSERT OR IGNORE INTO board_game_messages (key) VALUES (?)' : 'DELETE FROM board_game_messages WHERE key = ?').run(key).changes > 0;
}

/** Pairs of games that look alike but are different, lowest id first. */
export function getDistinctBoardGames(): { a: number; b: number }[] {
	return db.prepare('SELECT a, b FROM board_game_distinct').all() as { a: number; b: number }[];
}

export function setBoardGamesDistinct(a: number, b: number): void {
	db.prepare('INSERT OR IGNORE INTO board_game_distinct (a, b) VALUES (?, ?)').run(Math.min(a, b), Math.max(a, b));
}

/** The old name keeps leading to the game. 'taken' when another game has this name: those should be merged. */
export function renameBoardGame(id: number, name: string): 'ok' | 'taken' | 'unknown' {
	return db.transaction(() => {
		if (!db.prepare('SELECT 1 FROM board_games WHERE id = ?').get(id)) return 'unknown';
		const owner = findBoardGameId(gameKey(name));
		if (owner && owner !== id) {
			if (db.prepare('SELECT 1 FROM board_game_plays WHERE game_id = ? AND deleted_at IS NULL').get(owner)) return 'taken';
			mergeBoardGame(owner, id); // only deleted plays left: nobody sees that game any more
		}
		db.prepare('UPDATE board_games SET name = ? WHERE id = ?').run(name, id);
		db.prepare('INSERT OR REPLACE INTO board_game_names (key, game_id, name) VALUES (?, ?, ?)').run(gameKey(name), id, name);
		return 'ok';
	})();
}

/** Moves all plays and names of a game to another one. */
export function mergeBoardGame(id: number, into: number): boolean {
	return db.transaction(() => {
		const exists = db.prepare('SELECT 1 FROM board_games WHERE id = ?');
		if (id === into || !exists.get(id) || !exists.get(into)) return false;
		db.prepare('UPDATE board_game_plays SET game_id = ? WHERE game_id = ?').run(into, id);
		db.prepare('UPDATE board_game_names SET game_id = ? WHERE game_id = ?').run(into, id);
		db.prepare('DELETE FROM board_games WHERE id = ?').run(id);
		return true;
	})();
}

// Type definitions
export interface Season {
	id: number;
	year: number;
	name: string;
	is_active: number;
	created_at: string;
}

export interface Person {
	id: number;
	name: string;
	emoji: string;
	photo: string | null;
	is_active: number;
	created_at: string;
}

export interface Metric {
	id: number;
	name: string;
	name_nl: string | null;
	emoji: string;
	is_active: number;
	created_at: string;
}

export interface Entry {
	id: number;
	season_id: number;
	person_id: number;
	metric_id: number;
	entry_date: string;
	notes: string | null;
	tags: string | null;
	photo: string | null;
	proof_status: ProofStatus | null;
	proof_note: string | null;
	/** The text that was put on the photo, for the notification and the alt text */
	caption: string | null;
	/** 1 when the photo may appear in the feed. Photos from before the feed existed stay private. */
	shared: number;
	deleted_at: string | null;
	created_at: string;
}

export type ProofStatus = 'ok' | 'rejected';

export interface EntryWithNames extends Entry {
	person_name: string;
	person_emoji: string;
	metric_name: string;
}

export interface EntryAudit {
	id: number;
	entry_id: number;
	action: 'create' | 'update' | 'delete' | 'undelete';
	old_values: string | null;
	new_values: string | null;
	performed_by: 'tracker' | 'admin';
	performed_by_person_id: number | null;
	performed_at: string;
}

export interface Goal {
	id: number;
	season_id: number;
	person_id: number;
	metric_id: number;
	target: number;
	created_at: string;
	updated_at: string;
}

export interface GoalWithNames extends Goal {
	person_name: string;
	person_emoji: string;
	metric_name: string;
	metric_emoji: string;
}

export interface CountryVisit {
	id: number;
	season_id: number;
	person_id: number;
	country_code: string;
	country_name: string;
	visited_at: string;
}

export interface CountryVisitWithPerson extends CountryVisit {
	person_name: string;
	person_emoji: string;
}

// Query helpers
export function getActiveSeason(): Season | undefined {
	return db.prepare('SELECT * FROM seasons WHERE is_active = 1').get() as Season | undefined;
}

export function getSeasonById(id: number): Season | undefined {
	return db.prepare('SELECT * FROM seasons WHERE id = ?').get(id) as Season | undefined;
}

export function getSeasonByYear(year: number): Season | undefined {
	return db.prepare('SELECT * FROM seasons WHERE year = ?').get(year) as Season | undefined;
}

/** The season a tracker/admin chose to look at, or the active one. */
export function getViewedSeason(locals: { viewSeasonId?: number }): Season | undefined {
	return (locals.viewSeasonId !== undefined ? getSeasonById(locals.viewSeasonId) : undefined) ?? getActiveSeason();
}

export function getAllSeasons(): Season[] {
	return db.prepare('SELECT * FROM seasons ORDER BY year DESC').all() as Season[];
}

export function setActiveSeason(seasonId: number): void {
	db.transaction(() => {
		db.prepare('UPDATE seasons SET is_active = 0').run();
		db.prepare('UPDATE seasons SET is_active = 1 WHERE id = ?').run(seasonId);
	})();
}

export function createSeason(year: number, name: string): Season {
	const result = db.prepare('INSERT INTO seasons (year, name) VALUES (?, ?)').run(year, name);
	return db.prepare('SELECT * FROM seasons WHERE id = ?').get(result.lastInsertRowid) as Season;
}

export function getActivePeople(): Person[] {
	return db.prepare('SELECT * FROM people WHERE is_active = 1 ORDER BY name').all() as Person[];
}

export function getAllPeople(): Person[] {
	return db.prepare('SELECT * FROM people ORDER BY name').all() as Person[];
}

// Pool of unique emojis for auto-assignment
const EMOJI_POOL = [
	'🎯', '🦁', '🌸', '🎸', '✨', '🚀', '🌟', '🎨', '🦋', '🌈',
	'🔥', '💎', '🎭', '🎪', '🎬', '🎤', '🎵', '🏆', '⚡', '🌺',
	'🦊', '🐼', '🦄', '🐉', '🦅', '🐬', '🦎', '🦜', '🐙', '🦩',
	'🍀', '🌻', '🌴', '🍄', '🌵', '🍁', '🌊', '❄️', '🌙', '☀️',
	'🎲', '🎰', '🎳', '🎱', '🏀', '⚽', '🎾', '🏐', '🎿', '🏄'
];

function getNextUniqueEmoji(): string {
	const usedEmojis = db.prepare('SELECT emoji FROM people').all() as { emoji: string }[];
	const usedSet = new Set(usedEmojis.map(p => p.emoji));
	
	for (const emoji of EMOJI_POOL) {
		if (!usedSet.has(emoji)) {
			return emoji;
		}
	}
	// If all pool emojis are used, return a random one from extended set
	const fallback = ['🔮', '💫', '🌠', '🎆', '🎇', '🧨', '🎁', '🎀', '🪄', '🧸'];
	return fallback[Math.floor(Math.random() * fallback.length)];
}

export function createPerson(name: string, emoji?: string): Person {
	// Auto-assign unique emoji if not provided or if default
	const finalEmoji = (!emoji || emoji === '👤') ? getNextUniqueEmoji() : emoji;
	const result = db.prepare('INSERT INTO people (name, emoji) VALUES (?, ?)').run(name, finalEmoji);
	return db.prepare('SELECT * FROM people WHERE id = ?').get(result.lastInsertRowid) as Person;
}

export function updatePerson(id: number, name: string, isActive: boolean, emoji?: string): void {
	if (emoji !== undefined) {
		db.prepare('UPDATE people SET name = ?, is_active = ?, emoji = ? WHERE id = ?').run(name, isActive ? 1 : 0, emoji, id);
	} else {
		db.prepare('UPDATE people SET name = ?, is_active = ? WHERE id = ?').run(name, isActive ? 1 : 0, id);
	}
}

export function setPersonPhoto(id: number, photo: string | null): void {
	db.prepare('UPDATE people SET photo = ? WHERE id = ?').run(photo, id);
}

export function getActiveMetrics(): Metric[] {
	return db.prepare('SELECT * FROM metrics WHERE is_active = 1 ORDER BY name').all() as Metric[];
}

export function getAllMetrics(): Metric[] {
	return db.prepare('SELECT * FROM metrics ORDER BY name').all() as Metric[];
}

// Pool of unique emojis for metrics/activities auto-assignment
const METRIC_EMOJI_POOL = [
	'🏃', '🎂', '📚', '💪', '🎮', '🍕', '🎬', '🎵', '✈️', '🛒',
	'🏋️', '🧘', '🚴', '⛷️', '🏊', '🎯', '🎳', '🎲', '🃏', '♟️',
	'📝', '💻', '📱', '🎨', '📷', '🎤', '🎹', '🥁', '🎻', '🎸',
	'🍳', '🍰', '🍺', '☕', '🍷', '🥗', '🍔', '🌮', '🍣', '🍜',
	'🚗', '🚲', '🏠', '🌳', '🌊', '⛰️', '🏕️', '🎡', '🎢', '🎪'
];

function getNextUniqueMetricEmoji(): string {
	const usedEmojis = db.prepare('SELECT emoji FROM metrics').all() as { emoji: string }[];
	const usedSet = new Set(usedEmojis.map(m => m.emoji));
	
	for (const emoji of METRIC_EMOJI_POOL) {
		if (!usedSet.has(emoji)) {
			return emoji;
		}
	}
	// If all pool emojis are used, return a random one from extended set
	const fallback = ['📈', '📉', '📊', '🔔', '⭐', '💡', '🔧', '🎁', '🏅', '🎖️'];
	return fallback[Math.floor(Math.random() * fallback.length)];
}

export function createMetric(name: string, emoji?: string, nameNl?: string): Metric {
	// Auto-assign unique emoji if not provided or if default
	const finalEmoji = (!emoji || emoji === '📊') ? getNextUniqueMetricEmoji() : emoji;
	const result = db.prepare('INSERT INTO metrics (name, emoji, name_nl) VALUES (?, ?, ?)').run(name, finalEmoji, nameNl || null);
	return db.prepare('SELECT * FROM metrics WHERE id = ?').get(result.lastInsertRowid) as Metric;
}

export function updateMetric(id: number, name: string, isActive: boolean, emoji?: string, nameNl?: string): void {
	if (emoji !== undefined) {
		db.prepare('UPDATE metrics SET name = ?, is_active = ?, emoji = ?, name_nl = ? WHERE id = ?').run(name, isActive ? 1 : 0, emoji, nameNl || null, id);
	} else {
		db.prepare('UPDATE metrics SET name = ?, is_active = ?, name_nl = ? WHERE id = ?').run(name, isActive ? 1 : 0, nameNl || null, id);
	}
}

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

// Get weekly comparison stats (this week vs last week)
export function getWeeklyComparison(seasonId: number): { person_id: number; metric_id: number; this_week: number; last_week: number }[] {
	const now = new Date();
	const dayOfWeek = now.getDay(); // 0 = Sunday
	const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
	
	const thisMonday = new Date(now);
	thisMonday.setDate(now.getDate() + mondayOffset);
	thisMonday.setHours(0, 0, 0, 0);
	
	const lastMonday = new Date(thisMonday);
	lastMonday.setDate(thisMonday.getDate() - 7);
	
	const lastSunday = new Date(thisMonday);
	lastSunday.setDate(thisMonday.getDate() - 1);
	
	const thisMondayStr = localDateString(thisMonday);
	const lastMondayStr = localDateString(lastMonday);
	const lastSundayStr = localDateString(lastSunday);
	const todayStr = localDateString(now);
	
	return db.prepare(`
		SELECT 
			p.id as person_id,
			m.id as metric_id,
			COALESCE(SUM(CASE WHEN e.entry_date >= ? AND e.entry_date <= ? THEN 1 ELSE 0 END), 0) as this_week,
			COALESCE(SUM(CASE WHEN e.entry_date >= ? AND e.entry_date <= ? THEN 1 ELSE 0 END), 0) as last_week
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
	`).all(thisMondayStr, todayStr, lastMondayStr, lastSundayStr, seasonId) as { person_id: number; metric_id: number; this_week: number; last_week: number }[];
}

// Calculate current streak for each person/metric (consecutive days with at least one entry)
export function getStreaksSimple(seasonId: number): { person_id: number; metric_id: number; current_streak: number; longest_streak: number }[] {
	const today = new Date();
	const results: { person_id: number; metric_id: number; current_streak: number; longest_streak: number }[] = [];
	
	// Get all active people and metrics
	const people = db.prepare('SELECT id FROM people WHERE is_active = 1').all() as { id: number }[];
	const metrics = db.prepare('SELECT id FROM metrics WHERE is_active = 1').all() as { id: number }[];
	
	for (const person of people) {
		for (const metric of metrics) {
			// Get all entry dates for this person/metric, ordered descending
			const entries = db.prepare(`
				SELECT DISTINCT entry_date 
				FROM counted_entries 
				WHERE season_id = ? AND person_id = ? AND metric_id = ? AND deleted_at IS NULL
				ORDER BY entry_date DESC
			`).all(seasonId, person.id, metric.id) as { entry_date: string }[];
			
			const entryDates = new Set(entries.map(e => e.entry_date));
			
			// Calculate current streak (from today backwards)
			let currentStreak = 0;
			let checkDate = new Date(today);
			
			// Check if today has an entry, if not check yesterday
			const todayStr = localDateString(checkDate);
			if (!entryDates.has(todayStr)) {
				checkDate.setDate(checkDate.getDate() - 1);
			}
			
			while (true) {
				const dateStr = localDateString(checkDate);
				if (entryDates.has(dateStr)) {
					currentStreak++;
					checkDate.setDate(checkDate.getDate() - 1);
				} else {
					break;
				}
			}
			
			// Calculate longest streak
			let longestStreak = 0;
			let tempStreak = 0;
			const sortedDates = Array.from(entryDates).sort();
			
			for (let i = 0; i < sortedDates.length; i++) {
				if (i === 0) {
					tempStreak = 1;
				} else {
					const prevDate = new Date(sortedDates[i - 1]);
					const currDate = new Date(sortedDates[i]);
					const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
					
					if (diffDays === 1) {
						tempStreak++;
					} else {
						longestStreak = Math.max(longestStreak, tempStreak);
						tempStreak = 1;
					}
				}
			}
			longestStreak = Math.max(longestStreak, tempStreak);
			
			if (currentStreak > 0 || longestStreak > 0) {
				results.push({
					person_id: person.id,
					metric_id: metric.id,
					current_streak: currentStreak,
					longest_streak: longestStreak
				});
			}
		}
	}
	
	return results;
}

// Get goals with current progress
export function getGoalsWithProgress(seasonId: number): { person_id: number; metric_id: number; target: number; current: number; person_name: string; metric_name: string }[] {
	return db.prepare(`
		SELECT 
			g.person_id,
			g.metric_id,
			g.target,
			p.name as person_name,
			m.name as metric_name,
			COUNT(e.id) as current
		FROM goals g
		JOIN people p ON g.person_id = p.id
		JOIN metrics m ON g.metric_id = m.id
		LEFT JOIN counted_entries e ON e.person_id = g.person_id AND e.metric_id = g.metric_id AND e.season_id = g.season_id AND e.deleted_at IS NULL
		WHERE g.season_id = ?
		GROUP BY g.person_id, g.metric_id
		ORDER BY p.name, m.name
	`).all(seasonId) as { person_id: number; metric_id: number; target: number; current: number; person_name: string; metric_name: string }[];
}

// Get stats filtered by time period
export function getSeasonStatsFiltered(seasonId: number, period: 'today' | 'week' | 'month' | 'all'): { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	const now = new Date();
	let startDate: string;
	
	switch (period) {
		case 'today':
			startDate = localDateString(now);
			break;
		case 'week':
			const dayOfWeek = now.getDay();
			const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
			const monday = new Date(now);
			monday.setDate(now.getDate() + mondayOffset);
			startDate = localDateString(monday);
			break;
		case 'month':
			startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
			break;
		case 'all':
		default:
			startDate = '1970-01-01';
			break;
	}
	
	const endDate = localDateString(now);
	
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.entry_date >= ? AND e.entry_date <= ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId, startDate, endDate) as { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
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

// Audit log helper
function logAudit(entryId: number, action: 'create' | 'update' | 'delete' | 'undelete', performedBy: 'tracker' | 'admin', oldValues?: object, newValues?: object, personId?: number): void {
	db.prepare(`
		INSERT INTO entry_audit (entry_id, action, old_values, new_values, performed_by, performed_by_person_id)
		VALUES (?, ?, ?, ?, ?, ?)
	`).run(
		entryId,
		action,
		oldValues ? JSON.stringify(oldValues) : null,
		newValues ? JSON.stringify(newValues) : null,
		performedBy,
		personId ?? null
	);
}

export function getEntry(id: number): Entry | undefined {
	return db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Entry | undefined;
}

// Photos the whole group can see: the last days in the feed, the whole year in the album
export interface FeedEntry extends Entry {
	person_name: string;
	person_emoji: string;
	metric_name: string;
	metric_name_nl: string | null;
	metric_emoji: string;
}

const GROUP_QUERY = `
	SELECT e.*, p.name AS person_name, p.emoji AS person_emoji, m.name AS metric_name, m.name_nl AS metric_name_nl, m.emoji AS metric_emoji
	FROM entries e JOIN people p ON p.id = e.person_id JOIN metrics m ON m.id = e.metric_id
	WHERE e.photo IS NOT NULL AND e.deleted_at IS NULL AND p.is_active = 1
`;
const SHARED = 'AND e.shared = 1';
const IN_FEED = `AND e.created_at >= datetime('now', '-${FEED_DAYS} days')`;

export interface FeedReply {
	id: number;
	person_id: number;
	name: string;
	text: string;
}

export interface Post extends FeedEntry {
	photos: string[];
	reactions: { person_id: number; name: string; emoji: string }[];
	replies: FeedReply[];
	votes: { person_id: number; name: string }[];
	seenBy: string[];
}

/** Adds everything that hangs on an entry */
function asPosts(entries: FeedEntry[]): Post[] {
	type Row = { entry_id: number; person_id: number; name: string };
	const byEntry = <T extends { entry_id: number }>(sql: string) => groupBy(db.prepare(sql).all() as T[], (row) => row.entry_id);
	const photos = byEntry<{ entry_id: number; photo: string }>('SELECT entry_id, photo FROM entry_photos ORDER BY id');
	const reactions = byEntry<Row & { emoji: string }>('SELECT r.entry_id, r.person_id, p.name, r.emoji FROM feed_reactions r JOIN people p ON p.id = r.person_id ORDER BY p.name');
	const replies = byEntry<Row & FeedReply>('SELECT r.entry_id, r.id, r.person_id, p.name, r.text FROM feed_replies r JOIN people p ON p.id = r.person_id ORDER BY r.id');
	const votes = byEntry<Row>('SELECT v.entry_id, v.person_id, p.name FROM entry_votes v JOIN people p ON p.id = v.person_id WHERE p.is_active = 1 ORDER BY p.name');
	const views = byEntry<Row>('SELECT v.entry_id, v.person_id, p.name FROM feed_views v JOIN people p ON p.id = v.person_id ORDER BY p.name');
	return entries.map((e) => ({
		...e,
		photos: [e.photo!, ...(photos.get(e.id) ?? []).map((p) => p.photo)],
		reactions: (reactions.get(e.id) ?? []).map(({ person_id, name, emoji }) => ({ person_id, name, emoji })),
		replies: (replies.get(e.id) ?? []).map(({ id, person_id, name, text }) => ({ id, person_id, name, text })),
		votes: (votes.get(e.id) ?? []).map(({ person_id, name }) => ({ person_id, name })),
		seenBy: (views.get(e.id) ?? []).map((v) => v.name)
	}));
}

export function getFeed(): Post[] {
	return asPosts(db.prepare(`${GROUP_QUERY} ${SHARED} ${IN_FEED} ORDER BY e.id DESC LIMIT 100`).all() as FeedEntry[]);
}

/** All photos of a season, newest day first. `all`: also those from before people knew that the group would see them */
export function getAlbum(seasonId: number, all: boolean): Post[] {
	return asPosts(db.prepare(`${GROUP_QUERY} ${all ? '' : SHARED} AND e.season_id = ? ORDER BY e.entry_date DESC, e.id DESC`).all(seasonId) as FeedEntry[]);
}

/** The entry if the group may see it */
export function getFeedEntry(id: number): FeedEntry | undefined {
	return db.prepare(`${GROUP_QUERY} ${SHARED} AND e.id = ?`).get(id) as FeedEntry | undefined;
}

/** Id of the newest photo somebody else posted, for the dot in the menu */
export function getLatestFeedId(personId?: number): number {
	return (db.prepare(`SELECT MAX(id) AS id FROM (${GROUP_QUERY} ${SHARED} ${IN_FEED} AND e.person_id IS NOT ?)`).get(personId ?? null) as { id: number | null }).id ?? 0;
}

/**
 * Days in a row that somebody in the group posted a photo. For the group as a whole:
 * they keep it going together. Today does not break it until the day is over.
 */
export function getGroupStreak(): { days: number; today: boolean } {
	const times = db.prepare(`
		SELECT e.created_at FROM entries e JOIN people p ON p.id = e.person_id
		WHERE e.shared = 1 AND e.photo IS NOT NULL AND e.deleted_at IS NULL AND p.is_active = 1
	`).pluck().all() as string[];
	const posted = new Set(times.map((time) => localDateString(new Date(`${time.replace(' ', 'T')}Z`))));
	const day = new Date();
	day.setHours(12, 0, 0, 0);
	const today = posted.has(localDateString(day));
	let days = today ? 1 : 0;
	for (;;) {
		day.setDate(day.getDate() - 1);
		if (!posted.has(localDateString(day))) return { days, today };
		days++;
	}
}

export function getFeedReplies(entryId: number): FeedReply[] {
	return db.prepare('SELECT r.id, r.person_id, p.name, r.text FROM feed_replies r JOIN people p ON p.id = r.person_id WHERE r.entry_id = ? ORDER BY r.id').all(entryId) as FeedReply[];
}

export function countReplies(entryId: number, personId: number): number {
	return db.prepare('SELECT COUNT(*) FROM feed_replies WHERE entry_id = ? AND person_id = ?').pluck().get(entryId, personId) as number;
}

/** Returns the id */
export function addReply(entryId: number, personId: number, text: string): number {
	return Number(db.prepare('INSERT INTO feed_replies (entry_id, person_id, text) VALUES (?, ?, ?)').run(entryId, personId, text).lastInsertRowid);
}

/** With a person: only if it is theirs */
export function removeReply(entryId: number, replyId: number, personId?: number): boolean {
	return db.prepare('DELETE FROM feed_replies WHERE id = ? AND entry_id = ? AND (? IS NULL OR person_id = ?)').run(replyId, entryId, personId ?? null, personId ?? null).changes > 0;
}

export function addView(entryId: number, personId: number): void {
	db.prepare('INSERT OR IGNORE INTO feed_views (entry_id, person_id) VALUES (?, ?)').run(entryId, personId);
}

export function getFeedReactions(entryId: number): { person_id: number; name: string; emoji: string }[] {
	return db.prepare('SELECT r.person_id, p.name, r.emoji FROM feed_reactions r JOIN people p ON p.id = r.person_id WHERE r.entry_id = ?')
		.all(entryId) as { person_id: number; name: string; emoji: string }[];
}

export function setReaction(entryId: number, personId: number, emoji: string | null): void {
	if (emoji) db.prepare('INSERT OR REPLACE INTO feed_reactions (entry_id, person_id, emoji) VALUES (?, ?, ?)').run(entryId, personId, emoji);
	else db.prepare('DELETE FROM feed_reactions WHERE entry_id = ? AND person_id = ?').run(entryId, personId);
}

export interface PushSubscriptionRow {
	endpoint: string;
	p256dh: string;
	auth: string;
	locale: string;
}

/** One per phone or browser. Whoever logs in there last gets the notifications. */
export function savePushSubscription(sub: PushSubscriptionRow, personId?: number): void {
	db.prepare(`
		INSERT INTO push_subscriptions (endpoint, person_id, p256dh, auth, locale) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(endpoint) DO UPDATE SET person_id = excluded.person_id, p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale
	`).run(sub.endpoint, personId ?? null, sub.p256dh, sub.auth, sub.locale);
}

export interface PushChoices {
	photos: boolean;
	reminders: boolean;
}

export function getPushChoices(endpoint: string): PushChoices | undefined {
	const row = db.prepare('SELECT photos, reminders FROM push_subscriptions WHERE endpoint = ?').get(endpoint) as { photos: number; reminders: number } | undefined;
	return row && { photos: !!row.photos, reminders: !!row.reminders };
}

export function setPushChoices(endpoint: string, choices: PushChoices): boolean {
	return db.prepare('UPDATE push_subscriptions SET photos = ?, reminders = ? WHERE endpoint = ?').run(Number(choices.photos), Number(choices.reminders), endpoint).changes > 0;
}

export function getReminderSubscriptions(personId: number): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE person_id = ? AND reminders = 1').all(personId) as PushSubscriptionRow[];
}

/** False when this one was sent before, or when this person already got another one today. */
export function claimReminder(personId: number, key: string, today: string): boolean {
	return db.transaction(() => {
		if (db.prepare('SELECT 1 FROM reminders_sent WHERE person_id = ? AND (key = ? OR sent_on = ?)').get(personId, key, today)) return false;
		db.prepare('INSERT INTO reminders_sent (person_id, key, sent_on) VALUES (?, ?, ?)').run(personId, key, today);
		return true;
	})();
}

export function getLastEntryDate(seasonId: number, personId: number): string | null {
	return db.prepare('SELECT MAX(entry_date) FROM entries WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL').pluck().get(seasonId, personId) as string | null;
}

export function removePushSubscription(endpoint: string): void {
	db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
}

export function getPushSubscriptionsOf(personId: number): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE person_id = ?').all(personId) as PushSubscriptionRow[];
}

/** Who wants to hear about new photos, except the person it is about */
export function getPushSubscriptions(exceptPersonId: number | null): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE photos = 1 AND person_id IS NOT ?').all(exceptPersonId) as PushSubscriptionRow[];
}

/** Follows the votes, unless the tracker already decided */
function applyVotes(entryId: number): void {
	db.prepare(`
		UPDATE entries SET proof_status = CASE WHEN (
			SELECT COUNT(*) FROM entry_votes v JOIN people p ON p.id = v.person_id WHERE v.entry_id = entries.id AND p.is_active = 1
		) >= ? THEN 'rejected' END
		WHERE id = ? AND proof_status IS NOT 'ok'
	`).run(VOTES_NEEDED, entryId);
}

/** Somebody thinks this should not count, or changes their mind. Returns whether it counts now. */
export function voteAgainst(entryId: number, personId: number, against: boolean): boolean {
	return db.transaction(() => {
		if (against) db.prepare('INSERT OR IGNORE INTO entry_votes (entry_id, person_id) VALUES (?, ?)').run(entryId, personId);
		else db.prepare('DELETE FROM entry_votes WHERE entry_id = ? AND person_id = ?').run(entryId, personId);
		applyVotes(entryId);
		return getEntry(entryId)?.proof_status !== 'rejected';
	})();
}

/** The tracker says that it counts whatever the votes are, or leaves it to the group again. */
export function setOverruled(entryId: number, overruled: boolean): void {
	db.transaction(() => {
		db.prepare('UPDATE entries SET proof_status = ? WHERE id = ?').run(overruled ? 'ok' : null, entryId);
		if (!overruled) applyVotes(entryId);
	})();
}

export function getEntryByClientId(clientId: string, personId: number): Entry | undefined {
	return db.prepare('SELECT * FROM entries WHERE client_id = ? AND person_id = ?').get(clientId, personId) as Entry | undefined;
}

/** Every photo that somebody can still get to see */
export function getPhotosInUse(): string[] {
	return db.prepare(`
		SELECT photo FROM entries WHERE photo IS NOT NULL
		UNION SELECT photo FROM entry_photos
		UNION SELECT photo FROM set_photos
		UNION SELECT photo FROM people WHERE photo IS NOT NULL
	`).pluck().all() as string[];
}

/** What is in the photo backup; `removed` ones still have to be deleted there. */
export function getPhotoBackups(): { name: string; removed: number }[] {
	return db.prepare('SELECT name, removed FROM photo_backups').all() as { name: string; removed: number }[];
}

export function addPhotoBackup(name: string): void {
	db.prepare('INSERT OR IGNORE INTO photo_backups (name) VALUES (?)').run(name);
}

export function markPhotoRemoved(name: string): void {
	db.prepare('UPDATE photo_backups SET removed = 1 WHERE name = ?').run(name);
}

export function forgetPhotoBackup(name: string): void {
	db.prepare('DELETE FROM photo_backups WHERE name = ?').run(name);
}

/** Everything that counts this season, oldest first */
export function getCountedEntries(seasonId: number): { person_id: number; metric_id: number; entry_date: string; tags: string | null }[] {
	return db.prepare('SELECT person_id, metric_id, entry_date, tags FROM counted_entries WHERE season_id = ? ORDER BY entry_date, id').all(seasonId) as {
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
		logAudit(entry.id, 'update', 'tracker', undefined, { photo }, byPersonId);
	})();
}

/** Takes one photo off; if it was the first, the next one takes its place. */
export function removeEntryPhoto(entry: Entry, photo: string, byPersonId?: number): void {
	db.transaction(() => {
		const next = getEntryPhotos(entry)[1];
		if (photo === entry.photo) db.prepare('UPDATE entries SET photo = ? WHERE id = ?').run(next ?? null, entry.id);
		db.prepare('DELETE FROM entry_photos WHERE entry_id = ? AND photo = ?').run(entry.id, photo === entry.photo ? next : photo);
		logAudit(entry.id, 'update', 'tracker', { photo }, undefined, byPersonId);
	})();
}

export function createEntry(seasonId: number, personId: number, metricId: number, entryDate: string, notes?: string, tags?: string, photos: string[] = [], byPersonId?: number, caption?: string, clientId?: string): Entry {
	return db.transaction(() => {
	const [photo, ...extra] = photos;
	const result = db.prepare(`
		INSERT INTO entries (season_id, person_id, metric_id, entry_date, notes, tags, photo, caption, shared, client_id)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`).run(seasonId, personId, metricId, entryDate, notes || null, tags || null, photo || null, caption || null, photo ? 1 : 0, clientId ?? null);
	for (const name of extra) db.prepare('INSERT INTO entry_photos (entry_id, photo) VALUES (?, ?)').run(result.lastInsertRowid, name);

	const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(result.lastInsertRowid) as Entry;
	
	// Log the creation
	logAudit(entry.id, 'create', 'tracker', undefined, {
		season_id: seasonId,
		person_id: personId,
		metric_id: metricId,
		entry_date: entryDate,
		notes: notes || null,
		tags: tags || null,
		photo: photo || null
	}, byPersonId);
	
	return entry;
	})();
}

export function updateEntry(id: number, personId: number, metricId: number, entryDate: string, performedBy: 'tracker' | 'admin' = 'tracker', tags?: string | null): void {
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
		logAudit(id, 'update', performedBy, {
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

export function softDeleteEntry(id: number, performedBy: 'tracker' | 'admin' = 'admin', byPersonId?: number): void {
	db.transaction(() => {
		const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Entry;
		db.prepare(`UPDATE entries SET deleted_at = datetime('now') WHERE id = ?`).run(id);
		logAudit(id, 'delete', performedBy, {
			person_id: entry.person_id,
			metric_id: entry.metric_id,
			entry_date: entry.entry_date,
			notes: entry.notes
		}, undefined, byPersonId);
	})();
}

export function softDeleteEntries(ids: number[], performedBy: 'tracker' | 'admin' = 'admin'): void {
	db.transaction(() => {
		for (const id of ids) {
			softDeleteEntry(id, performedBy);
		}
	})();
}

export function undeleteEntry(id: number, performedBy: 'tracker' | 'admin' = 'admin'): void {
	db.transaction(() => {
		const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Entry;
		db.prepare('UPDATE entries SET deleted_at = NULL WHERE id = ?').run(id);
		logAudit(id, 'undelete', performedBy, undefined, {
			person_id: entry.person_id,
			metric_id: entry.metric_id,
			entry_date: entry.entry_date,
			notes: entry.notes
		});
	})();
}

export function undeleteEntries(ids: number[], performedBy: 'tracker' | 'admin' = 'admin'): void {
	db.transaction(() => {
		for (const id of ids) {
			undeleteEntry(id, performedBy);
		}
	})();
}

// Keep old function names for compatibility but they now do soft delete
export function deleteEntry(id: number): void {
	softDeleteEntry(id, 'admin');
}

export function deleteEntries(ids: number[]): void {
	softDeleteEntries(ids, 'admin');
}

// Get audit log for an entry
export function getEntryAuditLog(entryId: number): EntryAudit[] {
	return db.prepare(`
		SELECT * FROM entry_audit WHERE entry_id = ? ORDER BY performed_at DESC
	`).all(entryId) as EntryAudit[];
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

export function getSeasonStats(seasonId: number): { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId) as { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
}

export function getSeasonStatsInRange(seasonId: number, startDate: string, endDate: string): { person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			p.emoji as person_emoji,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.entry_date >= ? AND e.entry_date <= ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId, startDate, endDate) as { person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[];
}

export function exportAllData() {
	return {
		exportSchemaVersion: 2,
		seasons: db.prepare('SELECT * FROM seasons').all(),
		people: db.prepare('SELECT * FROM people').all(),
		metrics: db.prepare('SELECT * FROM metrics').all(),
		entries: db.prepare('SELECT * FROM entries').all(),
		entry_audit: db.prepare('SELECT * FROM entry_audit').all(),
		settings: db.prepare('SELECT key, updated_at FROM settings').all(), // Don't export PIN values!
		goals: db.prepare('SELECT * FROM goals').all(),
		achievements: db.prepare('SELECT * FROM achievements').all(),
		countries_visited: db.prepare('SELECT * FROM countries_visited').all(),
		custom_sports: db.prepare('SELECT * FROM custom_sports').all(),
		...Object.fromEntries(BOARD_GAME_TABLES.map(([table]) => [table, db.prepare(`SELECT * FROM ${table}`).all()])),
		entry_photos: db.prepare('SELECT * FROM entry_photos').all(),
		entry_votes: db.prepare('SELECT * FROM entry_votes').all(),
		photo_sets: db.prepare('SELECT * FROM photo_sets').all(),
		set_photos: db.prepare('SELECT * FROM set_photos').all(),
		exportedAt: new Date().toISOString()
	};
}

export interface ImportData {
	seasons?: Array<{ id: number; year: number; name: string; is_active: number; created_at: string }>;
	people?: Array<{ id: number; name: string; emoji: string; photo?: string | null; is_active: number; created_at: string }>;
	metrics?: Array<{ id: number; name: string; emoji: string; is_active: number; created_at: string }>;
	entries?: Array<{ id: number; season_id: number; person_id: number; metric_id: number; entry_date: string; notes: string | null; deleted_at: string | null; tags: string | null; photo?: string | null; proof_status?: string | null; proof_note?: string | null; caption?: string | null; shared?: number; created_at: string }>;
	entry_audit?: Array<{ id: number; entry_id: number; action: string; old_values: string | null; new_values: string | null; performed_at: string; performed_by: string; performed_by_person_id?: number | null }>;
	goals?: Array<{ id: number; season_id: number; person_id: number; metric_id: number; target: number; created_at: string; updated_at: string }>;
	achievements?: Array<{ id: number; season_id: number; person_id: number; achievement_key: string; unlocked_at: string }>;
	countries_visited?: Array<{ id: number; season_id: number; person_id: number; country_code: string; country_name: string; visited_at: string }>;
	custom_sports?: Array<{ id: number; value: string; name: string; emoji: string | null; status: string; merged_into: string | null; created_at: string }>;
	board_games?: Record<string, string | number>[];
	board_game_names?: Record<string, string | number>[];
	board_game_plays?: Record<string, string | number>[];
	board_game_players?: Record<string, string | number>[];
	board_game_messages?: Record<string, string | number>[];
	board_game_distinct?: Record<string, string | number>[];
	entry_photos?: Array<{ id: number; entry_id: number; photo: string }>;
	entry_votes?: Array<{ entry_id: number; person_id: number }>;
	photo_sets?: Array<{ id: number; season_id: number; person_id: number | null; title: string; text: string | null; taken_on: string; created_at: string }>;
	set_photos?: Array<{ id: number; set_id: number; person_id: number | null; photo: string; client_id: string | null }>;
	exportSchemaVersion?: number;
	exportedAt?: string;
}

export function importAllData(data: ImportData, mode: 'merge' | 'replace' = 'merge'): { success: boolean; imported: Record<string, number>; errors: string[] } {
	const imported: Record<string, number> = {};
	const errors: string[] = [];

	try {
		db.transaction(() => {
		const peopleBefore = getAllPeople();
		if (mode === 'replace') {
			// Clear existing data (in reverse order of dependencies)
			db.exec('DELETE FROM entry_audit');
			db.exec('DELETE FROM feed_reactions; DELETE FROM feed_replies; DELETE FROM feed_views; DELETE FROM entry_votes; DELETE FROM entry_photos');
			// A backup from before the photo sets must not wipe them
			if (data.photo_sets) db.exec('DELETE FROM set_photos; DELETE FROM photo_sets');
			db.exec('DELETE FROM entries');
			db.exec('DELETE FROM goals');
			db.exec('DELETE FROM achievements');
			db.exec('DELETE FROM countries_visited');
			db.exec('DELETE FROM custom_sports');
			// A backup from before the board games must not wipe them
			if (data.board_games) for (const [table] of BOARD_GAME_TABLES) db.exec(`DELETE FROM ${table}`);
			db.exec('DELETE FROM metrics');
			db.exec('DELETE FROM people');
			db.exec('DELETE FROM seasons');
		}
		
		// Import seasons
		if (data.seasons && data.seasons.length > 0) {
			const insertSeason = db.prepare(`
				INSERT OR REPLACE INTO seasons (id, year, name, is_active, created_at)
				VALUES (?, ?, ?, ?, ?)
			`);
			for (const season of data.seasons) {
				try {
					insertSeason.run(season.id, season.year, season.name, season.is_active, season.created_at);
					imported.seasons = (imported.seasons || 0) + 1;
				} catch (e) {
					errors.push(`Season ${season.year}: ${(e as Error).message}`);
				}
			}
		}
		
		// Import people
		if (data.people && data.people.length > 0) {
			const insertPerson = db.prepare(`
				INSERT OR REPLACE INTO people (id, name, emoji, photo, is_active, created_at)
				VALUES (?, ?, ?, ?, ?, ?)
			`);
			for (const person of data.people) {
				try {
					insertPerson.run(person.id, person.name, person.emoji, person.photo ?? null, person.is_active, person.created_at);
					imported.people = (imported.people || 0) + 1;
				} catch (e) {
					errors.push(`Person ${person.name}: ${(e as Error).message}`);
				}
			}
		}
		
		// Import metrics
		if (data.metrics && data.metrics.length > 0) {
			const insertMetric = db.prepare(`
				INSERT OR REPLACE INTO metrics (id, name, emoji, is_active, created_at)
				VALUES (?, ?, ?, ?, ?)
			`);
			for (const metric of data.metrics) {
				try {
					insertMetric.run(metric.id, metric.name, metric.emoji, metric.is_active, metric.created_at);
					imported.metrics = (imported.metrics || 0) + 1;
				} catch (e) {
					errors.push(`Metric ${metric.name}: ${(e as Error).message}`);
				}
			}
		}
		
		// Import entries
		if (data.entries && data.entries.length > 0) {
			const insertEntry = db.prepare(`
				INSERT OR REPLACE INTO entries (id, season_id, person_id, metric_id, entry_date, notes, deleted_at, tags, photo, proof_status, proof_note, caption, shared, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`);
			for (const entry of data.entries) {
				try {
					insertEntry.run(entry.id, entry.season_id, entry.person_id, entry.metric_id, entry.entry_date, entry.notes, entry.deleted_at, entry.tags, entry.photo ?? null, entry.proof_status ?? null, entry.proof_note ?? null, entry.caption ?? null, entry.shared ?? 0, entry.created_at);
					imported.entries = (imported.entries || 0) + 1;
				} catch (e) {
					errors.push(`Entry ${entry.id}: ${(e as Error).message}`);
				}
			}
		}
		
		// Import entry_audit
		if (data.entry_audit && data.entry_audit.length > 0) {
			const insertAudit = db.prepare(`
				INSERT OR REPLACE INTO entry_audit (id, entry_id, action, old_values, new_values, performed_at, performed_by, performed_by_person_id)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`);
			for (const audit of data.entry_audit) {
				try {
					insertAudit.run(audit.id, audit.entry_id, audit.action, audit.old_values, audit.new_values, audit.performed_at, audit.performed_by, audit.performed_by_person_id ?? null);
					imported.entry_audit = (imported.entry_audit || 0) + 1;
				} catch (e) {
					errors.push(`Audit ${audit.id}: ${(e as Error).message}`);
				}
			}
		}

		// Import goals
		if (data.goals && data.goals.length > 0) {
			const insertGoal = db.prepare(`
				INSERT OR REPLACE INTO goals (id, season_id, person_id, metric_id, target, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?)
			`);
			for (const goal of data.goals) {
				try {
					if (!Number.isInteger(goal.target) || goal.target < 1) throw new Error('target must be a whole number');
					insertGoal.run(goal.id, goal.season_id, goal.person_id, goal.metric_id, goal.target, goal.created_at, goal.updated_at);
					imported.goals = (imported.goals || 0) + 1;
				} catch (e) {
					errors.push(`Goal ${goal.id}: ${(e as Error).message}`);
				}
			}
		}

		// Import achievements
		if (data.achievements && data.achievements.length > 0) {
			const insertAchievement = db.prepare(`
				INSERT OR REPLACE INTO achievements (id, season_id, person_id, achievement_key, unlocked_at)
				VALUES (?, ?, ?, ?, ?)
			`);
			for (const achievement of data.achievements) {
				try {
					insertAchievement.run(achievement.id, achievement.season_id, achievement.person_id, achievement.achievement_key, achievement.unlocked_at);
					imported.achievements = (imported.achievements || 0) + 1;
				} catch (e) {
					errors.push(`Achievement ${achievement.id}: ${(e as Error).message}`);
				}
			}
		}

		// Import countries_visited
		if (data.countries_visited && data.countries_visited.length > 0) {
			const insertCountry = db.prepare(`
				INSERT OR REPLACE INTO countries_visited (id, season_id, person_id, country_code, country_name, visited_at)
				VALUES (?, ?, ?, ?, ?, ?)
			`);
			for (const country of data.countries_visited) {
				try {
					insertCountry.run(country.id, country.season_id, country.person_id, country.country_code, country.country_name, country.visited_at);
					imported.countries_visited = (imported.countries_visited || 0) + 1;
				} catch (e) {
					errors.push(`Country ${country.id}: ${(e as Error).message}`);
				}
			}
		}

		for (const sport of data.custom_sports ?? []) {
			try {
				db.prepare('INSERT OR REPLACE INTO custom_sports (id, value, name, emoji, status, merged_into, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
					.run(sport.id, sport.value, sport.name, sport.emoji, sport.status, sport.merged_into, sport.created_at);
				imported.custom_sports = (imported.custom_sports || 0) + 1;
			} catch (e) {
				errors.push(`Sport ${sport.name}: ${(e as Error).message}`);
			}
		}

		for (const [table, columns] of BOARD_GAME_TABLES) {
			const insert = db.prepare(`INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
			for (const row of data[table] ?? []) {
				try {
					insert.run(...columns.map((column) => row[column] ?? null));
					imported[table] = (imported[table] || 0) + 1;
				} catch (e) {
					errors.push(`${table}: ${(e as Error).message}`);
				}
			}
		}
		for (const row of data.entry_photos ?? []) {
			try {
				db.prepare('INSERT OR REPLACE INTO entry_photos (id, entry_id, photo) VALUES (?, ?, ?)').run(row.id, row.entry_id, row.photo);
				imported.entry_photos = (imported.entry_photos || 0) + 1;
			} catch (e) {
				errors.push(`Photo ${row.id}: ${(e as Error).message}`);
			}
		}
		for (const row of data.photo_sets ?? []) {
			try {
				db.prepare('INSERT OR REPLACE INTO photo_sets (id, season_id, person_id, title, text, taken_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
					.run(row.id, row.season_id, row.person_id, row.title, row.text, row.taken_on, row.created_at);
				imported.photo_sets = (imported.photo_sets || 0) + 1;
			} catch (e) {
				errors.push(`Photo set ${row.id}: ${(e as Error).message}`);
			}
		}
		for (const row of data.set_photos ?? []) {
			try {
				db.prepare('INSERT OR REPLACE INTO set_photos (id, set_id, person_id, photo, client_id) VALUES (?, ?, ?, ?, ?)').run(row.id, row.set_id, row.person_id, row.photo, row.client_id);
				imported.set_photos = (imported.set_photos || 0) + 1;
			} catch (e) {
				errors.push(`Photo ${row.photo}: ${(e as Error).message}`);
			}
		}
		for (const row of data.entry_votes ?? []) {
			try {
				db.prepare('INSERT OR REPLACE INTO entry_votes (entry_id, person_id) VALUES (?, ?)').run(row.entry_id, row.person_id);
				imported.entry_votes = (imported.entry_votes || 0) + 1;
			} catch (e) {
				errors.push(`Vote ${row.entry_id}: ${(e as Error).message}`);
			}
		}

		// A PIN belongs to a person id; drop it if that id now is somebody else
		const namesAfter = new Map(getAllPeople().map((p) => [p.id, p.name]));
		for (const person of peopleBefore) {
			if (namesAfter.get(person.id) !== person.name) {
				removePersonPin(person.id);
				if (person.id === getBoardGameKeeperId()) db.prepare('DELETE FROM settings WHERE key = ?').run(BOARD_GAME_KEEPER);
			}
		}
		assignBoardGameKeeper(db);

		})();
		loadCustomSports();
		return { success: true, imported, errors };
	} catch (e) {
		return { success: false, imported, errors: [...errors, (e as Error).message] };
	}
}

// Sports people add themselves: they can log with a new sport right away, the admin sorts it out later
function loadCustomSports(database: DatabaseType = db): void {
	setCustomSports(database.prepare(`SELECT value, name, emoji, status FROM custom_sports WHERE status != 'merged' ORDER BY name`).all() as CustomSport[]);
}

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
	loadCustomSports();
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
	loadCustomSports();
	return changed > 0;
}

/** Moves all entries of a custom sport to another sport. Typing the old name again leads there as well. */
export function mergeCustomSport(id: number, into: string): boolean {
	const sport = db.prepare(`SELECT value FROM custom_sports WHERE id = ? AND status != 'merged'`).get(id) as { value: string } | undefined;
	if (!sport || sport.value === into) return false;
	db.transaction(() => {
		const entries = db.prepare('SELECT id, tags FROM entries WHERE lower(tags) = ?').all(sport.value) as { id: number; tags: string }[];
		for (const entry of entries) {
			db.prepare('UPDATE entries SET tags = ? WHERE id = ?').run(into, entry.id);
			logAudit(entry.id, 'update', 'admin', { tags: entry.tags }, { tags: into });
		}
		db.prepare(`UPDATE custom_sports SET merged_into = ? WHERE merged_into = ?`).run(into, sport.value);
		db.prepare(`UPDATE custom_sports SET status = 'merged', merged_into = ? WHERE id = ?`).run(into, id);
	})();
	loadCustomSports();
	return true;
}

// PIN hashing helpers (scrypt — zero extra dependencies)
function hashPin(pin: string): string {
	const salt = randomBytes(16).toString('hex');
	const hash = scryptSync(pin, salt, 32);
	return `${salt}:${hash.toString('hex')}`;
}

function isHashedPin(stored: string): boolean {
	// format: 32 hex chars (salt) + ':' + 64 hex chars (hash)
	return /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(stored);
}

function checkPin(pin: string, stored: string): boolean {
	if (isHashedPin(stored)) {
		const salt = stored.slice(0, 32);
		const expected = Buffer.from(stored.slice(33), 'hex');
		const actual = scryptSync(pin, salt, 32) as Buffer;
		return timingSafeEqual(actual, expected);
	}
	// Legacy plaintext — constant-time compare, will be upgraded on success
	if (pin.length !== stored.length) return false;
	return timingSafeEqual(Buffer.from(pin), Buffer.from(stored));
}

// PIN management functions
export function validatePin(pin: string): 'tracker' | 'admin' | null {
	const trackerPin = getSetting('tracker_pin');
	const adminPin = getSetting('admin_pin');

	if (trackerPin && checkPin(pin, trackerPin)) {
		// Upgrade plaintext to hash on first successful login
		if (!isHashedPin(trackerPin)) setSetting('tracker_pin', hashPin(pin));
		return 'tracker';
	}
	if (adminPin && checkPin(pin, adminPin)) {
		if (!isHashedPin(adminPin)) setSetting('admin_pin', hashPin(pin));
		return 'admin';
	}
	return null;
}

// Participant PINs: one per person, stored hashed in settings so they never end up in people exports
const personPinKey = (personId: number) => `person_pin:${personId}`;

export function findPersonByPin(pin: string): Person | undefined {
	return getAllPeople().find((person) => {
		const stored = getSetting(personPinKey(person.id));
		return stored !== null && checkPin(pin, stored);
	});
}

export function getPersonIdsWithPin(): number[] {
	const rows = db.prepare(`SELECT key FROM settings WHERE key LIKE 'person_pin:%'`).all() as { key: string }[];
	return rows.map((row) => Number(row.key.split(':')[1]));
}

/** Creates a new PIN (replacing the old one) and returns it; only the hash is kept. */
export function generatePersonPin(personId: number): string {
	let pin: string;
	do {
		pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
	} while (validatePin(pin) || findPersonByPin(pin));
	removePushSubscriptionsOf(personId);
	setSetting(personPinKey(personId), hashPin(pin));
	return pin;
}

/** Sets a PIN the person chose. Returns false if someone already logs in with it. */
export function setPersonPin(personId: number, pin: string): boolean {
	const owner = findPersonByPin(pin);
	if (validatePin(pin) || (owner && owner.id !== personId)) return false;
	setSetting(personPinKey(personId), hashPin(pin));
	return true;
}

// The old login ends, so its phones should not keep getting photos either
function removePushSubscriptionsOf(personId: number): void {
	db.prepare('DELETE FROM push_subscriptions WHERE person_id = ?').run(personId);
}

export function removePersonPin(personId: number): void {
	removePushSubscriptionsOf(personId);
	db.prepare('DELETE FROM settings WHERE key = ?').run(personPinKey(personId));
}

// Invite link: one secret link for the whole group. Whoever has it can claim a person who has no PIN yet.
export function getInviteToken(): string | null {
	return getSetting('invite_token');
}

/** Makes a new link; the previous one stops working. */
export function createInviteToken(): string {
	const token = randomBytes(12).toString('base64url');
	setSetting('invite_token', token);
	return token;
}

export function removeInviteToken(): void {
	db.prepare(`DELETE FROM settings WHERE key = 'invite_token'`).run();
}

export function isInviteToken(token: unknown): boolean {
	const stored = getInviteToken();
	if (!stored || typeof token !== 'string') return false;
	const a = Buffer.from(token);
	const b = Buffer.from(stored);
	return a.length === b.length && timingSafeEqual(a, b);
}

const fingerprint = (stored: string | null) => (stored ? createHash('sha256').update(stored).digest('hex').slice(0, 16) : null);

/** The same for the tracker and the admin */
export function getRolePinFingerprint(role: 'tracker' | 'admin'): string | null {
	return fingerprint(getSetting(`${role}_pin`));
}

/** Changes whenever the PIN does, so sessions signed with it end when the PIN is replaced or the person deactivated. */
export function getPersonPinFingerprint(personId: number): string | null {
	const active = db.prepare('SELECT 1 FROM people WHERE id = ? AND is_active = 1').get(personId);
	const stored = active ? getSetting(personPinKey(personId)) : null;
	return fingerprint(stored);
}

export function changeTrackerPin(newPin: string): { success: boolean; error?: string } {
	if (!newPin || newPin.length < 4) {
		return { success: false, error: 'PIN must be at least 4 characters' };
	}

	const adminPin = getSetting('admin_pin');
	if (adminPin && checkPin(newPin, adminPin)) {
		return { success: false, error: 'Tracker PIN cannot be the same as Admin PIN' };
	}
	if (findPersonByPin(newPin)) {
		return { success: false, error: 'This PIN is already in use' };
	}

	setSetting('tracker_pin', hashPin(newPin));
	return { success: true };
}

export function changeAdminPin(newPin: string): { success: boolean; error?: string } {
	if (!newPin || newPin.length < 4) {
		return { success: false, error: 'PIN must be at least 4 characters' };
	}

	const trackerPin = getSetting('tracker_pin');
	if (trackerPin && checkPin(newPin, trackerPin)) {
		return { success: false, error: 'Admin PIN cannot be the same as Tracker PIN' };
	}
	if (findPersonByPin(newPin)) {
		return { success: false, error: 'This PIN is already in use' };
	}

	setSetting('admin_pin', hashPin(newPin));
	return { success: true };
}

// Goal management functions
export function getGoalsForSeason(seasonId: number): GoalWithNames[] {
	return db.prepare(`
		SELECT g.*, p.name as person_name, p.emoji as person_emoji, m.name as metric_name, m.emoji as metric_emoji
		FROM goals g
		JOIN people p ON g.person_id = p.id
		JOIN metrics m ON g.metric_id = m.id
		WHERE g.season_id = ?
		ORDER BY p.name, m.name
	`).all(seasonId) as GoalWithNames[];
}

export function getGoal(seasonId: number, personId: number, metricId: number): Goal | undefined {
	return db.prepare(`
		SELECT * FROM goals WHERE season_id = ? AND person_id = ? AND metric_id = ?
	`).get(seasonId, personId, metricId) as Goal | undefined;
}

export function setGoal(seasonId: number, personId: number, metricId: number, target: number): Goal {
	db.prepare(`
		INSERT INTO goals (season_id, person_id, metric_id, target)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(season_id, person_id, metric_id) 
		DO UPDATE SET target = excluded.target, updated_at = datetime('now')
	`).run(seasonId, personId, metricId, target);
	
	return db.prepare(`
		SELECT * FROM goals WHERE season_id = ? AND person_id = ? AND metric_id = ?
	`).get(seasonId, personId, metricId) as Goal;
}

export function deleteGoal(seasonId: number, personId: number, metricId: number): void {
	db.prepare(`DELETE FROM goals WHERE season_id = ? AND person_id = ? AND metric_id = ?`).run(seasonId, personId, metricId);
}

// Countries visited functions
export function getCountriesVisitedForSeason(seasonId: number): CountryVisitWithPerson[] {
	return db.prepare(`
		SELECT cv.*, p.name as person_name, p.emoji as person_emoji
		FROM countries_visited cv
		JOIN people p ON cv.person_id = p.id
		WHERE cv.season_id = ?
		ORDER BY p.name, cv.country_name
	`).all(seasonId) as CountryVisitWithPerson[];
}

export function getCountriesForPerson(seasonId: number, personId: number): CountryVisit[] {
	return db.prepare(`
		SELECT * FROM countries_visited 
		WHERE season_id = ? AND person_id = ?
		ORDER BY country_name
	`).all(seasonId, personId) as CountryVisit[];
}

export function addCountryVisit(seasonId: number, personId: number, countryCode: string, countryName: string): CountryVisit {
	db.prepare(`
		INSERT OR IGNORE INTO countries_visited (season_id, person_id, country_code, country_name)
		VALUES (?, ?, ?, ?)
	`).run(seasonId, personId, countryCode.toUpperCase(), countryName);
	
	return db.prepare(`
		SELECT * FROM countries_visited WHERE season_id = ? AND person_id = ? AND country_code = ?
	`).get(seasonId, personId, countryCode.toUpperCase()) as CountryVisit;
}

export function removeCountryVisit(seasonId: number, personId: number, countryCode: string): void {
	db.prepare(`
		DELETE FROM countries_visited WHERE season_id = ? AND person_id = ? AND country_code = ?
	`).run(seasonId, personId, countryCode.toUpperCase());
}

export function getCountriesStats(seasonId: number): { person_id: number; person_name: string; person_emoji: string; country_count: number; countries: string[] }[] {
	const visits = db.prepare(`
		SELECT cv.person_id, p.name as person_name, p.emoji as person_emoji, cv.country_name, cv.country_code
		FROM countries_visited cv
		JOIN people p ON cv.person_id = p.id
		WHERE cv.season_id = ?
		ORDER BY p.name, cv.country_name
	`).all(seasonId) as { person_id: number; person_name: string; person_emoji: string; country_name: string; country_code: string }[];

	const grouped = new Map<number, { person_name: string; person_emoji: string; countries: string[] }>();
	
	for (const visit of visits) {
		if (!grouped.has(visit.person_id)) {
			grouped.set(visit.person_id, { person_name: visit.person_name, person_emoji: visit.person_emoji, countries: [] });
		}
		grouped.get(visit.person_id)!.countries.push(visit.country_name);
	}

	return [...grouped.entries()].map(([person_id, data]) => ({
		person_id,
		person_name: data.person_name,
		person_emoji: data.person_emoji,
		country_count: data.countries.length,
		countries: data.countries
	})).sort((a, b) => b.country_count - a.country_count);
}

// Stats functions for monthly overview and trends
export function getMonthlyStats(seasonId: number): { month: string; person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			strftime('%Y-%m', e.entry_date) as month,
			p.id as person_id,
			p.name as person_name,
			p.emoji as person_emoji,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		GROUP BY month, p.id, m.id
		ORDER BY month, p.name, m.name
	`).all(seasonId) as { month: string; person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[];
}

export function getDailyStats(seasonId: number): { date: string; person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			e.entry_date as date,
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		GROUP BY e.entry_date, p.id, m.id
		ORDER BY e.entry_date
	`).all(seasonId) as { date: string; person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
}

export function getWeeklyStats(seasonId: number): { week: string; person_id: number; metric_id: number; count: number }[] {
	return db.prepare(`
		SELECT 
			strftime('%Y-W%W', e.entry_date) as week,
			e.person_id,
			e.metric_id,
			COUNT(e.id) as count
		FROM counted_entries e
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		GROUP BY week, e.person_id, e.metric_id
		ORDER BY week
	`).all(seasonId) as { week: string; person_id: number; metric_id: number; count: number }[];
}

// Enhanced streak data structure
export interface StreakData {
	person_id: number;
	person_name: string;
	person_emoji: string;
	// Daily streaks
	current_daily_streak: number;
	longest_daily_streak: number;
	longest_daily_streak_start: string | null;
	longest_daily_streak_end: string | null;
	// Weekly streaks  
	current_weekly_streak: number;
	longest_weekly_streak: number;
	longest_weekly_streak_start: string | null;
	longest_weekly_streak_end: string | null;
	// Monthly streaks
	current_monthly_streak: number;
	longest_monthly_streak: number;
	// Fun stats
	total_entries: number;
	busiest_day: string | null; // Day of week
	busiest_month: string | null;
	first_entry: string | null;
	last_entry: string | null;
	entries_per_week_avg: number;
}

// Streak calculation - returns comprehensive streak data per person per metric
export function getStreaks(seasonId: number, metricId: number): StreakData[] {
	// Get all entries for this metric, ordered by person and date
	const entries = db.prepare(`
		SELECT e.person_id, p.name as person_name, p.emoji as person_emoji, e.entry_date
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		ORDER BY e.person_id, e.entry_date
	`).all(seasonId, metricId) as { person_id: number; person_name: string; person_emoji: string; entry_date: string }[];
	
	// Group by person
	const byPerson = new Map<number, { name: string; emoji: string; dates: string[] }>();
	for (const entry of entries) {
		if (!byPerson.has(entry.person_id)) {
			byPerson.set(entry.person_id, { name: entry.person_name, emoji: entry.person_emoji, dates: [] });
		}
		byPerson.get(entry.person_id)!.dates.push(entry.entry_date);
	}
	
	const today = localDateString();
	const results: StreakData[] = [];
	
	for (const [personId, data] of byPerson) {
		// Get unique dates sorted
		const uniqueDates = [...new Set(data.dates)].sort();
		if (uniqueDates.length === 0) {
			results.push(createEmptyStreakData(personId, data.name, data.emoji));
			continue;
		}
		
		// Calculate daily streaks
		const dailyStreaks = calculateDailyStreaks(uniqueDates, today);
		
		// Calculate weekly streaks
		const weeklyStreaks = calculateWeeklyStreaks(uniqueDates);
		
		// Calculate monthly streaks
		const monthlyStreaks = calculateMonthlyStreaks(uniqueDates);
		
		// Calculate fun stats
		const funStats = calculateFunStats(data.dates, uniqueDates);
		
		results.push({
			person_id: personId,
			person_name: data.name,
			person_emoji: data.emoji,
			...dailyStreaks,
			...weeklyStreaks,
			...monthlyStreaks,
			...funStats
		});
	}
	
	// Add people with no entries
	const allPeople = getActivePeople();
	for (const person of allPeople) {
		if (!byPerson.has(person.id)) {
			results.push(createEmptyStreakData(person.id, person.name, person.emoji));
		}
	}
	
	return results.sort((a, b) => a.person_name.localeCompare(b.person_name));
}

function createEmptyStreakData(personId: number, name: string, emoji: string): StreakData {
	return {
		person_id: personId,
		person_name: name,
		person_emoji: emoji,
		current_daily_streak: 0,
		longest_daily_streak: 0,
		longest_daily_streak_start: null,
		longest_daily_streak_end: null,
		current_weekly_streak: 0,
		longest_weekly_streak: 0,
		longest_weekly_streak_start: null,
		longest_weekly_streak_end: null,
		current_monthly_streak: 0,
		longest_monthly_streak: 0,
		total_entries: 0,
		busiest_day: null,
		busiest_month: null,
		first_entry: null,
		last_entry: null,
		entries_per_week_avg: 0
	};
}

function calculateDailyStreaks(uniqueDates: string[], today: string) {
	let currentStreak = 0;
	let longestStreak = 0;
	let longestStart = uniqueDates[0];
	let longestEnd = uniqueDates[0];
	let streak = 1;
	let streakStart = uniqueDates[0];
	
	for (let i = 1; i < uniqueDates.length; i++) {
		const prevDate = new Date(uniqueDates[i - 1]);
		const currDate = new Date(uniqueDates[i]);
		const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
		
		if (diffDays === 1) {
			streak++;
		} else {
			if (streak > longestStreak) {
				longestStreak = streak;
				longestStart = streakStart;
				longestEnd = uniqueDates[i - 1];
			}
			streak = 1;
			streakStart = uniqueDates[i];
		}
	}
	
	// Check final streak
	if (streak > longestStreak) {
		longestStreak = streak;
		longestStart = streakStart;
		longestEnd = uniqueDates[uniqueDates.length - 1];
	}
	
	// Check if current streak is active (includes today or yesterday)
	const lastDate = uniqueDates[uniqueDates.length - 1];
	const lastDateObj = new Date(lastDate);
	const todayObj = new Date(today);
	const diffToToday = Math.round((todayObj.getTime() - lastDateObj.getTime()) / (1000 * 60 * 60 * 24));
	
	if (diffToToday <= 1) {
		currentStreak = streak;
	}
	
	return {
		current_daily_streak: currentStreak,
		longest_daily_streak: longestStreak,
		longest_daily_streak_start: longestStart,
		longest_daily_streak_end: longestEnd
	};
}

// ISO week: starts on Monday and belongs to the year its Thursday is in
function getWeekKey(date: Date): string {
	const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
	thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
	const year = thursday.getUTCFullYear();
	const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * 86400000)) + 1;
	return `${year}-W${String(week).padStart(2, '0')}`;
}

function calculateWeeklyStreaks(uniqueDates: string[]) {
	const weeks = [...new Set(uniqueDates.map(d => getWeekKey(new Date(d))))].sort();
	
	if (weeks.length === 0) {
		return {
			current_weekly_streak: 0,
			longest_weekly_streak: 0,
			longest_weekly_streak_start: null,
			longest_weekly_streak_end: null
		};
	}
	
	let currentStreak = 0;
	let longestStreak = 1;
	let longestStart = weeks[0];
	let longestEnd = weeks[0];
	let streak = 1;
	let streakStart = weeks[0];
	
	for (let i = 1; i < weeks.length; i++) {
		const [prevYear, prevW] = weeks[i - 1].split('-W').map(Number);
		const [currYear, currW] = weeks[i].split('-W').map(Number);
		
		const isConsecutive = (currYear === prevYear && currW === prevW + 1) || 
			(currYear === prevYear + 1 && prevW >= 52 && currW === 1);
		
		if (isConsecutive) {
			streak++;
		} else {
			if (streak > longestStreak) {
				longestStreak = streak;
				longestStart = streakStart;
				longestEnd = weeks[i - 1];
			}
			streak = 1;
			streakStart = weeks[i];
		}
	}
	
	// Check final streak
	if (streak > longestStreak) {
		longestStreak = streak;
		longestStart = streakStart;
		longestEnd = weeks[weeks.length - 1];
	}
	
	// Check if current streak is active
	const now = new Date();
	const currentWeekKey = getWeekKey(now);
	const lastWeek = weeks[weeks.length - 1];
	const [lastYear, lastW] = lastWeek.split('-W').map(Number);
	const [currYear, currW] = currentWeekKey.split('-W').map(Number);
	
	const isCurrentOrPrevious = lastWeek === currentWeekKey || 
		(currYear === lastYear && currW === lastW + 1) ||
		(currYear === lastYear + 1 && lastW >= 52 && currW === 1);
	
	if (isCurrentOrPrevious) {
		currentStreak = streak;
	}
	
	return {
		current_weekly_streak: currentStreak,
		longest_weekly_streak: longestStreak,
		longest_weekly_streak_start: longestStart,
		longest_weekly_streak_end: longestEnd
	};
}

function calculateMonthlyStreaks(uniqueDates: string[]) {
	const months = [...new Set(uniqueDates.map(d => d.substring(0, 7)))].sort();
	
	if (months.length === 0) {
		return { current_monthly_streak: 0, longest_monthly_streak: 0 };
	}
	
	let currentStreak = 0;
	let longestStreak = 1;
	let streak = 1;
	
	for (let i = 1; i < months.length; i++) {
		const [prevYear, prevM] = months[i - 1].split('-').map(Number);
		const [currYear, currM] = months[i].split('-').map(Number);
		
		const isConsecutive = (currYear === prevYear && currM === prevM + 1) || 
			(currYear === prevYear + 1 && prevM === 12 && currM === 1);
		
		if (isConsecutive) {
			streak++;
		} else {
			longestStreak = Math.max(longestStreak, streak);
			streak = 1;
		}
	}
	longestStreak = Math.max(longestStreak, streak);
	
	// Check if current streak is active
	const now = new Date();
	const currentMonth = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
	const lastMonth = months[months.length - 1];
	const [lastYear, lastM] = lastMonth.split('-').map(Number);
	const [currYear, currM] = currentMonth.split('-').map(Number);
	
	const isCurrentOrPrevious = lastMonth === currentMonth || 
		(currYear === lastYear && currM === lastM + 1) ||
		(currYear === lastYear + 1 && lastM === 12 && currM === 1);
	
	if (isCurrentOrPrevious) {
		currentStreak = streak;
	}
	
	return { current_monthly_streak: currentStreak, longest_monthly_streak: longestStreak };
}

function calculateFunStats(allDates: string[], uniqueDates: string[]) {
	const dayOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	
	// Count by day of week
	const dayCounts: Record<string, number> = {};
	for (const date of allDates) {
		const day = dayOfWeek[new Date(date).getDay()];
		dayCounts[day] = (dayCounts[day] || 0) + 1;
	}
	const busiestDay = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
	
	// Count by month
	const monthCounts: Record<string, number> = {};
	for (const date of allDates) {
		const month = monthNames[new Date(date).getMonth()];
		monthCounts[month] = (monthCounts[month] || 0) + 1;
	}
	const busiestMonth = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
	
	// Calculate entries per week average
	const firstEntry = uniqueDates[0];
	const lastEntry = uniqueDates[uniqueDates.length - 1];
	const weekSpan = Math.max(1, Math.ceil((new Date(lastEntry).getTime() - new Date(firstEntry).getTime()) / (7 * 24 * 60 * 60 * 1000)));
	const entriesPerWeekAvg = Math.round((allDates.length / weekSpan) * 10) / 10;
	
	return {
		total_entries: allDates.length,
		busiest_day: busiestDay,
		busiest_month: busiestMonth,
		first_entry: firstEntry,
		last_entry: lastEntry,
		entries_per_week_avg: entriesPerWeekAvg
	};
}

// Achievement functions
export interface UnlockedAchievement {
	key: string;
	unlocked_at: string;
}

export function getPersonAchievements(seasonId: number, personId: number): UnlockedAchievement[] {
	return db.prepare(`
		SELECT achievement_key as key, unlocked_at
		FROM achievements
		WHERE season_id = ? AND person_id = ?
		ORDER BY unlocked_at DESC
	`).all(seasonId, personId) as UnlockedAchievement[];
}

export function unlockAchievement(seasonId: number, personId: number, achievementKey: string): boolean {
	try {
		db.prepare(`
			INSERT OR IGNORE INTO achievements (season_id, person_id, achievement_key)
			VALUES (?, ?, ?)
		`).run(seasonId, personId, achievementKey);
		return true;
	} catch {
		return false;
	}
}

export function checkAndUnlockAchievements(seasonId: number, personId: number): string[] {
	const newlyUnlocked: string[] = [];
	const existing = new Set(getPersonAchievements(seasonId, personId).map(a => a.key));
	
	// Get person's entries
	const entries = db.prepare(`
		SELECT e.*, m.name as metric_name
		FROM counted_entries e
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.person_id = ? AND e.deleted_at IS NULL
		ORDER BY e.entry_date
	`).all(seasonId, personId) as { entry_date: string; metric_name: string }[];
	
	const totalEntries = entries.length;
	const uniqueDates = [...new Set(entries.map(e => e.entry_date))].sort();
	const uniqueMetrics = new Set(entries.map(e => e.metric_name));
	
	// First entry
	if (totalEntries >= 1 && !existing.has('first_entry')) {
		unlockAchievement(seasonId, personId, 'first_entry');
		newlyUnlocked.push('first_entry');
	}
	
	// Entry milestones
	const milestones = [
		{ count: 10, key: 'entries_10' },
		{ count: 25, key: 'entries_25' },
		{ count: 50, key: 'entries_50' },
		{ count: 100, key: 'entries_100' },
		{ count: 200, key: 'entries_200' }
	];
	
	for (const { count, key } of milestones) {
		if (totalEntries >= count && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Daily streaks
	let maxStreak = 1;
	let currentStreak = 1;
	for (let i = 1; i < uniqueDates.length; i++) {
		const prev = new Date(uniqueDates[i - 1]);
		const curr = new Date(uniqueDates[i]);
		const diff = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
		if (diff === 1) {
			currentStreak++;
			maxStreak = Math.max(maxStreak, currentStreak);
		} else {
			currentStreak = 1;
		}
	}
	
	const streakMilestones = [
		{ days: 3, key: 'streak_3d' },
		{ days: 7, key: 'streak_7d' },
		{ days: 14, key: 'streak_14d' },
		{ days: 30, key: 'streak_30d' }
	];
	
	for (const { days, key } of streakMilestones) {
		if (maxStreak >= days && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Weekly streaks
	const weeks = [...new Set(uniqueDates.map(d => getWeekKey(new Date(d))))].sort();
	
	let maxWeeklyStreak = 1;
	let weeklyStreak = 1;
	for (let i = 1; i < weeks.length; i++) {
		const [prevYear, prevW] = weeks[i - 1].split('-W').map(Number);
		const [currYear, currW] = weeks[i].split('-W').map(Number);
		if ((currYear === prevYear && currW === prevW + 1) || (currYear === prevYear + 1 && prevW >= 52 && currW === 1)) {
			weeklyStreak++;
			maxWeeklyStreak = Math.max(maxWeeklyStreak, weeklyStreak);
		} else {
			weeklyStreak = 1;
		}
	}
	
	const weeklyMilestones = [
		{ weeks: 4, key: 'weekly_4' },
		{ weeks: 8, key: 'weekly_8' },
		{ weeks: 12, key: 'weekly_12' }
	];
	
	for (const { weeks: w, key } of weeklyMilestones) {
		if (maxWeeklyStreak >= w && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Early bird (January entries)
	const hasJanuaryEntry = entries.some(e => e.entry_date.includes('-01-'));
	if (hasJanuaryEntry && !existing.has('early_bird')) {
		unlockAchievement(seasonId, personId, 'early_bird');
		newlyUnlocked.push('early_bird');
	}
	
	// All rounder (entries in all metrics)
	const activeMetrics = getActiveMetrics();
	if (uniqueMetrics.size >= activeMetrics.length && activeMetrics.length > 0 && !existing.has('all_rounder')) {
		unlockAchievement(seasonId, personId, 'all_rounder');
		newlyUnlocked.push('all_rounder');
	}
	
	// Consistency king (entries every month)
	const months = new Set(entries.map(e => e.entry_date.substring(0, 7)));
	if (months.size === 12 && !existing.has('consistency_king')) {
		unlockAchievement(seasonId, personId, 'consistency_king');
		newlyUnlocked.push('consistency_king');
	}
	
	// Goal-based achievements
	const goals = getGoalsForSeason(seasonId).filter(g => g.person_id === personId);
	for (const goal of goals) {
		const metricEntries = entries.filter(e => {
			const metric = activeMetrics.find(m => m.name === e.metric_name);
			return metric?.id === goal.metric_id;
		}).length;
		
		// Perfectionist - hit goal exactly
		if (metricEntries === goal.target && !existing.has('perfectionist')) {
			unlockAchievement(seasonId, personId, 'perfectionist');
			newlyUnlocked.push('perfectionist');
		}
		
		// Goal crusher - exceed by 50%
		if (metricEntries >= goal.target * 1.5 && !existing.has('goal_crusher')) {
			unlockAchievement(seasonId, personId, 'goal_crusher');
			newlyUnlocked.push('goal_crusher');
		}
	}
	
	return newlyUnlocked;
}

// Enhanced stats data for improved stats page
export interface DayOfWeekStats {
	day: string;
	dayIndex: number;
	count: number;
	percentage: number;
}

export interface PersonalBest {
	type: string;
	value: number;
	date?: string;
	details?: string;
}

export interface ConsistencyData {
	person_id: number;
	person_name: string;
	person_emoji: string;
	total_weeks: number;
	active_weeks: number;
	consistency_percentage: number;
	weeks_with_4plus: number;
	longest_gap_days: number;
}

export function getDayOfWeekStats(seasonId: number): DayOfWeekStats[] {
	const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	
	const results = db.prepare(`
		SELECT 
			CAST(strftime('%w', entry_date) AS INTEGER) as day_index,
			COUNT(*) as count
		FROM counted_entries
		WHERE season_id = ? AND deleted_at IS NULL
		GROUP BY day_index
		ORDER BY day_index
	`).all(seasonId) as { day_index: number; count: number }[];
	
	const totalEntries = results.reduce((sum, r) => sum + r.count, 0);
	
	// Fill in all days including zeros
	return dayNames.map((day, index) => {
		const found = results.find(r => r.day_index === index);
		const count = found?.count || 0;
		return {
			day,
			dayIndex: index,
			count,
			percentage: totalEntries > 0 ? Math.round((count / totalEntries) * 100) : 0
		};
	});
}

export function getPersonalBests(seasonId: number): Record<number, PersonalBest[]> {
	const people = getActivePeople();
	const results: Record<number, PersonalBest[]> = {};
	
	for (const person of people) {
		const bests: PersonalBest[] = [];
		
		// Best single day (most entries in one day)
		const bestDay = db.prepare(`
			SELECT entry_date, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY entry_date
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { entry_date: string; count: number } | undefined;
		
		if (bestDay && bestDay.count > 0) {
			bests.push({
				type: 'best_day',
				value: bestDay.count,
				date: bestDay.entry_date,
				details: `${bestDay.count} entries on ${bestDay.entry_date}`
			});
		}
		
		// Best week
		const bestWeek = db.prepare(`
			SELECT strftime('%Y-W%W', entry_date) as week, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY week
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { week: string; count: number } | undefined;
		
		if (bestWeek && bestWeek.count > 0) {
			bests.push({
				type: 'best_week',
				value: bestWeek.count,
				details: `${bestWeek.count} entries in ${bestWeek.week}`
			});
		}
		
		// Best month
		const bestMonth = db.prepare(`
			SELECT strftime('%Y-%m', entry_date) as month, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY month
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { month: string; count: number } | undefined;
		
		if (bestMonth && bestMonth.count > 0) {
			bests.push({
				type: 'best_month',
				value: bestMonth.count,
				details: `${bestMonth.count} entries in ${bestMonth.month}`
			});
		}
		
		// Longest gap between entries
		const entries = db.prepare(`
			SELECT DISTINCT entry_date
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			ORDER BY entry_date
		`).all(seasonId, person.id) as { entry_date: string }[];
		
		if (entries.length > 1) {
			let longestGap = 0;
			let gapStart = '';
			let gapEnd = '';
			for (let i = 1; i < entries.length; i++) {
				const prev = new Date(entries[i - 1].entry_date);
				const curr = new Date(entries[i].entry_date);
				const gap = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
				if (gap > longestGap) {
					longestGap = gap;
					gapStart = entries[i - 1].entry_date;
					gapEnd = entries[i].entry_date;
				}
			}
			if (longestGap > 1) {
				bests.push({
					type: 'longest_gap',
					value: longestGap,
					details: `${longestGap} days gap (${gapStart} to ${gapEnd})`
				});
			}
		}
		
		results[person.id] = bests;
	}
	
	return results;
}

export function getConsistencyScores(seasonId: number): ConsistencyData[] {
	const people = getActivePeople();
	const season = getSeasonById(seasonId);
	if (!season) return [];
	
	// Calendar weeks up to today, Monday first, like the %W below
	const daysBefore = (new Date(season.year, 0, 1).getDay() + 6) % 7;
	const totalWeeks = Math.ceil((seasonDayOfYear(season.year) + daysBefore) / 7);
	
	const results: ConsistencyData[] = [];
	
	for (const person of people) {
		// Get weekly entry counts
		const weeklyStats = db.prepare(`
			SELECT strftime('%Y-W%W', entry_date) as week, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY week
		`).all(seasonId, person.id) as { week: string; count: number }[];
		
		const activeWeeks = weeklyStats.length;
		const weeks4Plus = weeklyStats.filter(w => w.count >= 4).length;
		
		// Get all entry dates for gap calculation
		const entries = db.prepare(`
			SELECT DISTINCT entry_date
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			ORDER BY entry_date
		`).all(seasonId, person.id) as { entry_date: string }[];
		
		let longestGap = 0;
		if (entries.length > 1) {
			for (let i = 1; i < entries.length; i++) {
				const prev = new Date(entries[i - 1].entry_date);
				const curr = new Date(entries[i].entry_date);
				const gap = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
				longestGap = Math.max(longestGap, gap);
			}
		}
		
		results.push({
			person_id: person.id,
			person_name: person.name,
			person_emoji: person.emoji,
			total_weeks: totalWeeks,
			active_weeks: activeWeeks,
			consistency_percentage: Math.round((activeWeeks / totalWeeks) * 100),
			weeks_with_4plus: weeks4Plus,
			longest_gap_days: longestGap
		});
	}
	
	return results.sort((a, b) => b.consistency_percentage - a.consistency_percentage);
}

export function getStreakWarnings(seasonId: number): { person_id: number; person_name: string; person_emoji: string; metric_name: string; metric_emoji: string; current_streak: number; last_entry: string; days_since: number }[] {
	const metrics = getActiveMetrics();
	const warnings: { person_id: number; person_name: string; person_emoji: string; metric_name: string; metric_emoji: string; current_streak: number; last_entry: string; days_since: number }[] = [];
	const today = new Date();
	
	for (const metric of metrics) {
		const streaks = getStreaks(seasonId, metric.id);
		for (const streak of streaks) {
			if (streak.current_daily_streak >= 2 && streak.last_entry) {
				const lastEntry = new Date(streak.last_entry);
				const daysSince = Math.floor((today.getTime() - lastEntry.getTime()) / (1000 * 60 * 60 * 24));
				// Warning if streak is at risk (last entry was today or yesterday but not today)
				if (daysSince === 1) {
					warnings.push({
						person_id: streak.person_id,
						person_name: streak.person_name,
						person_emoji: streak.person_emoji,
						metric_name: metric.name,
						metric_emoji: metric.emoji,
						current_streak: streak.current_daily_streak,
						last_entry: streak.last_entry,
						days_since: daysSince
					});
				}
			}
		}
	}
	
	return warnings;
}

// Get sports progression data by sport type (tag) over time
export interface SportProgressionData {
	tag: string;
	month: string;
	count: number;
	cumulative: number;
}

export function getSportProgression(seasonId: number): SportProgressionData[] {
	// Find the "Sporting" metric
	const sportingMetric = getActiveMetrics().find(m => m.name.toLowerCase() === 'sporting');
	if (!sportingMetric) return [];
	
	const rows = db.prepare(`
		SELECT 
			tags,
			strftime('%Y-%m', entry_date) as month,
			COUNT(*) as count
		FROM counted_entries 
		WHERE season_id = ? 
			AND metric_id = ?
			AND deleted_at IS NULL
			AND tags IS NOT NULL
			AND tags != ''
		GROUP BY tags, strftime('%Y-%m', entry_date)
		ORDER BY tags, month
	`).all(seasonId, sportingMetric.id) as { tags: string; month: string; count: number }[];
	
	// Calculate cumulative totals per tag
	const cumulativeByTag = new Map<string, number>();
	const results: SportProgressionData[] = [];
	
	for (const row of rows) {
		const current = cumulativeByTag.get(row.tags) || 0;
		const newCumulative = current + row.count;
		cumulativeByTag.set(row.tags, newCumulative);
		
		results.push({
			tag: row.tags,
			month: row.month,
			count: row.count,
			cumulative: newCumulative
		});
	}
	
	return results;
}

// Get sport totals summary
export interface SportTotals {
	/** English name */
	tag: string;
	value: string;
	total: number;
	percentage: number;
}

export function getSportTotals(seasonId: number): SportTotals[] {
	// Find the "Sporting" metric
	const sportingMetric = getActiveMetrics().find(m => m.name.toLowerCase() === 'sporting');
	if (!sportingMetric) return [];
	
	const rows = db.prepare(`
		SELECT 
			tags,
			COUNT(*) as total
		FROM counted_entries 
		WHERE season_id = ? 
			AND metric_id = ?
			AND deleted_at IS NULL
			AND tags IS NOT NULL
			AND tags != ''
		GROUP BY tags
		ORDER BY total DESC
	`).all(seasonId, sportingMetric.id) as { tags: string; total: number }[];
	
	const normalizeSportTag = (rawTag: string): string => {
		const input = rawTag.trim();
		if (!input) return 'other';

		try {
			const parsed = JSON.parse(input);
			if (Array.isArray(parsed) && parsed.length > 0) {
				const first = parsed.find((tag) => typeof tag === 'string' && tag.trim().length > 0);
				if (typeof first === 'string') {
					return canonicalSportTag(first.trim().toLowerCase());
				}
			}
			if (typeof parsed === 'string' && parsed.trim().length > 0) {
				return canonicalSportTag(parsed.trim().toLowerCase());
			}
		} catch {
			// Non-JSON tag format
		}

		if (input.includes(',')) {
			const first = input.split(',')[0].trim();
			if (first) return canonicalSportTag(first.toLowerCase());
		}

		return canonicalSportTag(input.toLowerCase());
	};

	const totalsByTag = new Map<string, number>();
	for (const row of rows) {
		const normalized = normalizeSportTag(row.tags);
		totalsByTag.set(normalized, (totalsByTag.get(normalized) || 0) + row.total);
	}

	const grandTotal = Array.from(totalsByTag.values()).reduce((sum, value) => sum + value, 0);
	
	// Build a display-name map from the shared source of truth
	const sportDisplayNames: Record<string, string> = {
		...Object.fromEntries(allSports().map(s => [s.value, s.englishLabel])),
		...Object.fromEntries(Object.entries(SPORT_ALIASES).map(([alias, canonical]) => {
			const sport = SPORTS.find(s => s.value === canonical);
			return [alias, sport?.englishLabel ?? alias];
		})),
		...Object.fromEntries(Object.entries(LEGACY_SPORT_DISPLAY).map(([k, v]) => [k, v.englishLabel])),
	};
	
	return Array.from(totalsByTag.entries())
		.sort(([, totalA], [, totalB]) => totalB - totalA)
		.map(([tag, total]) => ({
			tag: sportDisplayNames[tag] || tag.charAt(0).toUpperCase() + tag.slice(1),
			value: tag,
			total,
			percentage: grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0
		}));
}

// Get sport progression per person with cumulative data for trend lines
export interface SportProgressionByPerson {
	person_id: number;
	person_name: string;
	person_emoji: string;
	date: string;
	count: number;
	cumulative: number;
}

export function getSportProgressionByPerson(seasonId: number): SportProgressionByPerson[] {
	// Find the "Sporting" metric
	const sportingMetric = getActiveMetrics().find(m => m.name.toLowerCase() === 'sporting');
	if (!sportingMetric) return [];
	
	const rows = db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			p.emoji as person_emoji,
			e.entry_date as date,
			COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? 
			AND e.metric_id = ?
			AND e.deleted_at IS NULL
		GROUP BY p.id, e.entry_date
		ORDER BY p.id, e.entry_date
	`).all(seasonId, sportingMetric.id) as { person_id: number; person_name: string; person_emoji: string; date: string; count: number }[];
	
	// Calculate cumulative totals per person
	const cumulativeByPerson = new Map<number, number>();
	const results: SportProgressionByPerson[] = [];
	
	for (const row of rows) {
		const current = cumulativeByPerson.get(row.person_id) || 0;
		const newCumulative = current + row.count;
		cumulativeByPerson.set(row.person_id, newCumulative);
		
		results.push({
			person_id: row.person_id,
			person_name: row.person_name,
			person_emoji: row.person_emoji,
			date: row.date,
			count: row.count,
			cumulative: newCumulative
		});
	}
	
	return results;
}

// Historical seasons data - archived final results from previous years
// These are static snapshots since we didn't have full tracking back then
export interface HistoricalSeasonResult {
	person_name: string;
	person_emoji: string;
	score: number | null; // null means no information
	rank: number;
}

export interface HistoricalSeason {
	year: number;
	name: string;
	metric: string;
	metric_emoji: string;
	description: string;
	results: HistoricalSeasonResult[];
}

// Static historical data - these are final results from past seasons
export const HISTORICAL_SEASONS: HistoricalSeason[] = [
	{
		year: 2025,
		name: 'Season 2025',
		metric: 'Sporting',
		metric_emoji: '🏃',
		description: 'Our first year tracking sporting activities for the whole group!',
		results: [
			{ person_name: 'Cas', person_emoji: '🎯', score: 147, rank: 1 },
			{ person_name: 'Liz', person_emoji: '✨', score: 77, rank: 2 },
			{ person_name: 'Bas', person_emoji: '🚀', score: 71, rank: 3 },
			{ person_name: 'Joris', person_emoji: '🦁', score: 67, rank: 4 },
			{ person_name: 'Eva', person_emoji: '🌸', score: 44, rank: 5 },
			{ person_name: 'Rik', person_emoji: '🎸', score: 20, rank: 6 }
		]
	},
	{
		year: 2024,
		name: 'Season 2024',
		metric: 'Cakes Eaten',
		metric_emoji: '🎂',
		description: 'The original challenge - tracking cakes eaten throughout the year!',
		results: [
			{ person_name: 'Joris', person_emoji: '🦁', score: 33, rank: 1 },
			{ person_name: 'Rik', person_emoji: '🎸', score: 20, rank: 2 },
			{ person_name: 'Cas', person_emoji: '🎯', score: 19.5, rank: 3 },
			{ person_name: 'Liz', person_emoji: '✨', score: 7, rank: 4 },
			{ person_name: 'Eva', person_emoji: '🌸', score: 1, rank: 5 },
			{ person_name: 'Bastiaan', person_emoji: '🚀', score: null, rank: 6 }
		]
	}
];

// Finished seasons, newest first: the static ones plus every tracked season before the active one
export function getHistoricalSeasons(): HistoricalSeason[] {
	const active = getActiveSeason();
	if (!active) return HISTORICAL_SEASONS;

	const tracked = getAllSeasons()
		.filter((s) => s.year < active.year && !HISTORICAL_SEASONS.some((h) => h.year === s.year))
		.map((s): HistoricalSeason => {
			const scores = db.prepare(`
				SELECT p.name as person_name, p.emoji as person_emoji, SUM(LOWER(m.name) = 'sporting') as score
				FROM counted_entries e
				JOIN people p ON p.id = e.person_id
				JOIN metrics m ON m.id = e.metric_id
				WHERE e.season_id = ? AND e.deleted_at IS NULL
				GROUP BY p.id
				ORDER BY score DESC, p.name
			`).all(s.id) as { person_name: string; person_emoji: string; score: number }[];
			return {
				year: s.year,
				name: s.name,
				metric: 'Sporting',
				metric_emoji: '🏃',
				description: 'Tracked all year in this app.',
				results: scores.map((r) => ({ ...r, rank: scores.filter((o) => o.score > r.score).length + 1 }))
			};
		})
		.filter((s) => s.results.length > 0);

	return [...tracked, ...HISTORICAL_SEASONS].sort((a, b) => b.year - a.year);
}

/** The most recent finished sporting season before `year`, used as the comparison baseline. */
export function getPreviousSportingSeason(year: number): HistoricalSeason | undefined {
	return getHistoricalSeasons().find((s) => s.metric === 'Sporting' && s.year < year);
}

export function getHistoricalSeasonByYear(year: number): HistoricalSeason | undefined {
	return getHistoricalSeasons().find(s => s.year === year);
}

// ==========================================
// HISTORICAL ANALYTICS & COMPARISON FUNCTIONS
// ==========================================

// Normalize names between historical data and current people
function normalizeName(name: string): string {
	const normalizations: Record<string, string> = {
		'Bastiaan': 'Bas',
		'Bas': 'Bas'
	};
	return normalizations[name] || name;
}

// Previous season's sporting totals, used as baseline for projections
export interface SportingBaseline {
	person_name: string;
	person_emoji: string;
	final_score: number;
}

export function getSportingBaselines(year: number): Map<string, SportingBaseline> {
	const baselines = new Map<string, SportingBaseline>();
	const previous = getPreviousSportingSeason(year);
	
	if (previous) {
		for (const result of previous.results) {
			if (result.score !== null) {
				const normalized = normalizeName(result.person_name);
				baselines.set(normalized, {
					person_name: normalized,
					person_emoji: result.person_emoji,
					final_score: result.score
				});
			}
		}
	}
	
	return baselines;
}

// Legacy badges - championships won in previous seasons
export interface LegacyBadge {
	year: number;
	metric: string;
	metric_emoji: string;
	rank: number;
	score: number | null;
	badge_emoji: string;
	badge_name: string;
}

export function getLegacyBadgesForPerson(personName: string): LegacyBadge[] {
	const normalizedName = normalizeName(personName);
	const badges: LegacyBadge[] = [];
	
	for (const season of getHistoricalSeasons()) {
		const result = season.results.find(r => normalizeName(r.person_name) === normalizedName);
		if (result && result.rank <= 3) {
			const badgeEmoji = result.rank === 1 ? '🏆' : result.rank === 2 ? '🥈' : '🥉';
			const badgeName = result.rank === 1 ? 'Champion' : result.rank === 2 ? 'Runner-up' : 'Bronze';
			badges.push({
				year: season.year,
				metric: season.metric,
				metric_emoji: season.metric_emoji,
				rank: result.rank,
				score: result.score,
				badge_emoji: badgeEmoji,
				badge_name: `${season.metric_emoji} ${badgeName} ${season.year}`
			});
		}
	}
	
	return badges;
}

// All-time leaderboard - aggregate scores across all seasons
export interface AllTimeStats {
	person_name: string;
	person_emoji: string;
	total_score: number;
	championships: number;
	podiums: number;
	seasons_participated: number;
	best_finish: number;
	by_metric: Record<string, number>;
}

export function getAllTimeLeaderboard(): AllTimeStats[] {
	const statsMap = new Map<string, AllTimeStats>();
	
	// Process historical seasons
	for (const season of getHistoricalSeasons()) {
		for (const result of season.results) {
			const name = normalizeName(result.person_name);
			
			if (!statsMap.has(name)) {
				statsMap.set(name, {
					person_name: name,
					person_emoji: result.person_emoji,
					total_score: 0,
					championships: 0,
					podiums: 0,
					seasons_participated: 0,
					best_finish: 999,
					by_metric: {}
				});
			}
			
			const stats = statsMap.get(name)!;
			if (result.score !== null) {
				stats.total_score += result.score;
				stats.by_metric[season.metric] = (stats.by_metric[season.metric] || 0) + result.score;
			}
			if (result.rank === 1) stats.championships++;
			if (result.rank <= 3) stats.podiums++;
			stats.seasons_participated++;
			if (result.rank < stats.best_finish) stats.best_finish = result.rank;
		}
	}
	
	return Array.from(statsMap.values()).sort((a, b) => b.championships - a.championships || b.podiums - a.podiums || b.total_score - a.total_score);
}

// Dynasty tracking - consecutive wins
export interface Dynasty {
	person_name: string;
	person_emoji: string;
	metric: string;
	years: number[];
	length: number;
}

export function getDynasties(): Dynasty[] {
	// Group by metric and person
	const metricWins = new Map<string, { person: string; emoji: string; years: number[] }[]>();
	
	for (const season of getHistoricalSeasons()) {
		const winner = season.results.find(r => r.rank === 1);
		if (winner) {
			if (!metricWins.has(season.metric)) {
				metricWins.set(season.metric, []);
			}
			metricWins.get(season.metric)!.push({
				person: normalizeName(winner.person_name),
				emoji: winner.person_emoji,
				years: [season.year]
			});
		}
	}
	
	// Find consecutive wins (dynasties of 2+ years)
	const dynasties: Dynasty[] = [];
	// For now with only 2 different metrics, no dynasty possible yet
	// This will be useful when more seasons are added
	
	return dynasties;
}

// Year-over-year comparison for current season vs historical
export interface YearOverYearComparison {
	person_name: string;
	person_emoji: string;
	current_score: number;
	previous_score: number | null;
	previous_year: number;
	metric: string;
	difference: number | null;
	percentage_change: number | null;
	pace_projection: number;
	on_track_to_beat: boolean;
}

export function getYearOverYearComparison(seasonId: number, currentDayOfYear: number): YearOverYearComparison[] {
	// Get current season stats
	const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId) as { id: number; year: number } | undefined;
	if (!season) return [];
	
	// Get current sporting stats
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const previousSeason = getPreviousSportingSeason(season.year);
	if (!previousSeason) return [];
	
	const comparisons: YearOverYearComparison[] = [];
	const progressRatio = currentDayOfYear / daysInYear(season.year);
	
	for (const current of currentStats) {
		const historical = previousSeason.results.find(r => normalizeName(r.person_name) === normalizeName(current.person_name));
		const previousScore = historical?.score ?? null;
		const expectedAtThisPoint = previousScore !== null ? Math.round(previousScore * progressRatio) : null;
		const projectedFinal = Math.round(current.count / progressRatio);
		
		comparisons.push({
			person_name: current.person_name,
			person_emoji: current.person_emoji,
			current_score: current.count,
			previous_score: previousScore,
			previous_year: previousSeason.year,
			metric: 'Sporting',
			difference: expectedAtThisPoint !== null ? current.count - expectedAtThisPoint : null,
			percentage_change: expectedAtThisPoint !== null && expectedAtThisPoint > 0 
				? Math.round(((current.count - expectedAtThisPoint) / expectedAtThisPoint) * 100) 
				: null,
			pace_projection: projectedFinal,
			on_track_to_beat: previousScore !== null ? projectedFinal > previousScore : true
		});
	}
	
	return comparisons.sort((a, b) => (b.percentage_change ?? 0) - (a.percentage_change ?? 0));
}

// Personal records tracking
export interface PersonalRecord {
	person_name: string;
	person_emoji: string;
	metric: string;
	metric_emoji: string;
	record_year: number;
	record_score: number;
	current_score: number;
	current_pace: number;
	on_track_to_beat: boolean;
	percentage_of_record: number;
}

export function getPersonalRecords(seasonId: number, currentDayOfYear: number): PersonalRecord[] {
	const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId) as { id: number; year: number } | undefined;
	if (!season) return [];
	
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const records: PersonalRecord[] = [];
	const progressRatio = currentDayOfYear / daysInYear(season.year);
	
	// Find personal best for each person from historical data
	const pastSportingSeasons = getHistoricalSeasons().filter(s => s.metric === 'Sporting' && s.year < season.year);
	for (const current of currentStats) {
		const normalizedName = normalizeName(current.person_name);
		let bestScore = 0;
		let bestYear = 0;
		let bestMetric = '';
		let bestMetricEmoji = '';
		
		for (const past of pastSportingSeasons) {
			const sportResult = past.results.find(r => normalizeName(r.person_name) === normalizedName);
			if (sportResult && sportResult.score !== null && sportResult.score > bestScore) {
				bestScore = sportResult.score;
				bestYear = past.year;
				bestMetric = past.metric;
				bestMetricEmoji = past.metric_emoji;
			}
		}
		
		if (bestScore > 0) {
			const projectedFinal = Math.round(current.count / progressRatio);
			records.push({
				person_name: current.person_name,
				person_emoji: current.person_emoji,
				metric: bestMetric,
				metric_emoji: bestMetricEmoji,
				record_year: bestYear,
				record_score: bestScore,
				current_score: current.count,
				current_pace: projectedFinal,
				on_track_to_beat: projectedFinal > bestScore,
				percentage_of_record: Math.round((current.count / bestScore) * 100)
			});
		}
	}
	
	return records.sort((a, b) => b.percentage_of_record - a.percentage_of_record);
}

// Head-to-head historical comparison between two people
export interface HeadToHeadHistory {
	person1: { name: string; emoji: string };
	person2: { name: string; emoji: string };
	seasons: {
		year: number;
		metric: string;
		metric_emoji: string;
		person1_score: number | null;
		person2_score: number | null;
		person1_rank: number;
		person2_rank: number;
		winner: 1 | 2 | 0;
	}[];
	total_wins: { person1: number; person2: number; ties: number };
}

export function getHeadToHeadHistory(person1Name: string, person2Name: string): HeadToHeadHistory {
	const norm1 = normalizeName(person1Name);
	const norm2 = normalizeName(person2Name);
	
	const result: HeadToHeadHistory = {
		person1: { name: person1Name, emoji: '👤' },
		person2: { name: person2Name, emoji: '👤' },
		seasons: [],
		total_wins: { person1: 0, person2: 0, ties: 0 }
	};
	
	for (const season of getHistoricalSeasons()) {
		const p1 = season.results.find(r => normalizeName(r.person_name) === norm1);
		const p2 = season.results.find(r => normalizeName(r.person_name) === norm2);
		
		if (p1) result.person1.emoji = p1.person_emoji;
		if (p2) result.person2.emoji = p2.person_emoji;
		
		if (p1 && p2) {
			let winner: 1 | 2 | 0 = 0;
			if (p1.score !== null && p2.score !== null) {
				if (p1.score > p2.score) {
					winner = 1;
					result.total_wins.person1++;
				} else if (p2.score > p1.score) {
					winner = 2;
					result.total_wins.person2++;
				} else {
					result.total_wins.ties++;
				}
			}
			
			result.seasons.push({
				year: season.year,
				metric: season.metric,
				metric_emoji: season.metric_emoji,
				person1_score: p1.score,
				person2_score: p2.score,
				person1_rank: p1.rank,
				person2_rank: p2.rank,
				winner
			});
		}
	}
	
	return result;
}

// Improvement tracking - who improved the most between seasons
export interface ImprovementStats {
	person_name: string;
	person_emoji: string;
	from_year: number;
	to_year: number;
	metric: string;
	from_rank: number;
	to_rank: number;
	rank_improvement: number;
	from_score: number | null;
	to_score: number | null;
	score_improvement: number | null;
}

export function getImprovementStats(): ImprovementStats[] {
	return [];
}

// Timeline data for visualization
export interface TimelineData {
	years: number[];
	people: {
		name: string;
		emoji: string;
		data: { year: number; score: number | null; rank: number; metric: string }[];
	}[];
}

export function getTimelineData(): TimelineData {
	const years = getHistoricalSeasons().map(s => s.year).sort((a, b) => a - b);
	const peopleMap = new Map<string, { emoji: string; data: { year: number; score: number | null; rank: number; metric: string }[] }>();
	
	for (const season of getHistoricalSeasons()) {
		for (const result of season.results) {
			const name = normalizeName(result.person_name);
			if (!peopleMap.has(name)) {
				peopleMap.set(name, { emoji: result.person_emoji, data: [] });
			}
			peopleMap.get(name)!.data.push({
				year: season.year,
				score: result.score,
				rank: result.rank,
				metric: season.metric
			});
		}
	}
	
	return {
		years,
		people: Array.from(peopleMap.entries()).map(([name, data]) => ({
			name,
			emoji: data.emoji,
			data: data.data.sort((a, b) => a.year - b.year)
		}))
	};
}

/** Workouts a day to expect from somebody, from last season. New people get the average of the group. */
export function getUsualPace(year: number, personName: string): number {
	const previous = getPreviousSportingSeason(year);
	const scores = previous?.results.flatMap((r) => r.score ?? []) ?? [];
	if (!previous || scores.length === 0) return 0;
	const own = previous.results.find((r) => normalizeName(r.person_name) === normalizeName(personName))?.score;
	return (own ?? scores.reduce((sum, n) => sum + n, 0) / scores.length) / daysInYear(previous.year);
}

// Forecast from this year's entries and last season, see $lib/forecast
export interface Prediction {
	person_name: string;
	person_emoji: string;
	current_score: number;
	days_elapsed: number;
	daily_average: number;
	projected_final: number;
	/** The total ends up between these four times out of five */
	projected_low: number;
	projected_high: number;
	projected_rank: number;
	confidence: 'low' | 'medium' | 'high';
	comparison_to_previous: {
		year: number;
		would_beat: boolean;
		difference: number;
	} | null;
}

export function getPredictions(seasonId: number, currentDayOfYear: number): Prediction[] {
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const season = getSeasonById(seasonId);
	if (!season) return [];
	const previousSeason = getPreviousSportingSeason(season.year);
	
	const predictions: Prediction[] = currentStats.map(stat => {
		const dailyAvg = stat.count / currentDayOfYear;
		const total = forecastTotal({ count: stat.count, dayOfYear: currentDayOfYear, year: season.year, usual: getUsualPace(season.year, stat.person_name) });
		const projectedFinal = total.expected;
		const historical = previousSeason?.results.find(r => normalizeName(r.person_name) === normalizeName(stat.person_name));
		const previousScore = historical?.score ?? null;
		
		// Confidence based on days elapsed
		let confidence: 'low' | 'medium' | 'high' = 'low';
		if (currentDayOfYear >= 90) confidence = 'medium';
		if (currentDayOfYear >= 180) confidence = 'high';
		
		return {
			person_name: stat.person_name,
			person_emoji: stat.person_emoji,
			current_score: stat.count,
			days_elapsed: currentDayOfYear,
			daily_average: Math.round(dailyAvg * 100) / 100,
			projected_final: projectedFinal,
			projected_low: total.low,
			projected_high: total.high,
			projected_rank: 0, // Will be set after sorting
			confidence,
			comparison_to_previous: previousSeason && previousScore !== null ? {
				year: previousSeason.year,
				would_beat: projectedFinal > previousScore,
				difference: projectedFinal - previousScore
			} : null
		};
	});
	
	// Sort by projected final and assign ranks
	predictions.sort((a, b) => b.projected_final - a.projected_final);
	predictions.forEach((p, i) => p.projected_rank = i + 1);
	
	return predictions;
}

// Get XP stats for a person (for leveling system)
export function getPersonXPStats(seasonId: number, personId: number): {
	totalEntries: number;
	longestStreak: number;
	currentStreak: number;
	achievementsUnlocked: { rarity: 'common' | 'rare' | 'epic' | 'legendary' }[];
	goalsCompleted: number;
	goalsExceeded: number;
	uniqueSports: number;
	weeksWithActivity: number;
} {
	// Get total entries
	const entriesResult = db.prepare(`
		SELECT COUNT(*) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
	`).get(seasonId, personId) as { count: number };
	const totalEntries = entriesResult.count;

	// Get unique dates for streak calculation
	const dates = db.prepare(`
		SELECT DISTINCT entry_date
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
		ORDER BY entry_date
	`).all(seasonId, personId) as { entry_date: string }[];

	// Calculate streaks
	let longestStreak = 0;
	let currentStreak = 0;
	if (dates.length > 0) {
		longestStreak = 1;
		currentStreak = 1;
		const today = localDateString();
		const yesterday = localDateString(new Date(Date.now() - 86400000));
		
		for (let i = 1; i < dates.length; i++) {
			const prev = new Date(dates[i - 1].entry_date);
			const curr = new Date(dates[i].entry_date);
			const diff = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
			if (diff === 1) {
				currentStreak++;
				longestStreak = Math.max(longestStreak, currentStreak);
			} else {
				currentStreak = 1;
			}
		}
		
		// Check if current streak is still active
		const lastDate = dates[dates.length - 1].entry_date;
		if (lastDate !== today && lastDate !== yesterday) {
			currentStreak = 0;
		}
	}

	// Get achievements with their rarity
	const achievements = getPersonAchievements(seasonId, personId);
	const achievementsWithRarity = achievements.map(a => {
		const def = ACHIEVEMENTS.find(def => def.key === a.key);
		return { rarity: def?.rarity || 'common' as const };
	});

	// Get goals completion status
	const goals = db.prepare(`
		SELECT g.target, 
			(SELECT COUNT(*) FROM counted_entries e WHERE e.season_id = g.season_id AND e.person_id = g.person_id AND e.metric_id = g.metric_id AND e.deleted_at IS NULL) as current
		FROM goals g
		WHERE g.season_id = ? AND g.person_id = ?
	`).all(seasonId, personId) as { target: number; current: number }[];

	let goalsCompleted = 0;
	let goalsExceeded = 0;
	for (const goal of goals) {
		if (goal.current >= goal.target) {
			goalsCompleted++;
			if (goal.current > goal.target * 1.5) {
				goalsExceeded++;
			}
		}
	}

	// Get unique sports
	const sports = db.prepare(`
		SELECT COUNT(DISTINCT tags) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL AND tags IS NOT NULL AND tags != ''
	`).get(seasonId, personId) as { count: number };
	const uniqueSports = sports.count;

	// Get weeks with activity
	const weeks = db.prepare(`
		SELECT COUNT(DISTINCT strftime('%Y-%W', entry_date)) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
	`).get(seasonId, personId) as { count: number };
	const weeksWithActivity = weeks.count;

	return {
		totalEntries,
		longestStreak,
		currentStreak,
		achievementsUnlocked: achievementsWithRarity,
		goalsCompleted,
		goalsExceeded,
		uniqueSports,
		weeksWithActivity
	};
}
