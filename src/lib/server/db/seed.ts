import type { Database as DatabaseType } from 'better-sqlite3';
import { hashPin, isHashedPin } from './pinHash';

// Seed data if tables are empty
export function seedDatabase(database: DatabaseType, dbPath: string) {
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
export function startSeason2027(database: DatabaseType) {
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

export const BOARD_GAME_KEEPER = 'board_game_keeper';

// Rik makes the next quiz. Stored by id, so it stays his when somebody is renamed.
export function assignBoardGameKeeper(database: DatabaseType) {
	database.prepare(`
		INSERT OR IGNORE INTO settings (key, value)
		SELECT ?, CAST(id AS TEXT) FROM people WHERE lower(name) = 'rik' AND is_active = 1 ORDER BY id LIMIT 1
	`).run(BOARD_GAME_KEEPER);
}
