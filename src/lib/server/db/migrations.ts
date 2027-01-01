import { renameSync, rmSync } from 'node:fs';
import type { Database as DatabaseType } from 'better-sqlite3';
import { createSchema } from './schema';

export interface Migration {
	/** What changes, for the log */
	name: string;
	up: (database: DatabaseType) => void;
}

/**
 * Every change to the database, oldest first. SQLite keeps how many were done in `user_version`.
 *
 * To change the database: add one at the end, for example
 *     { name: 'weight of an entry', up: (database) => database.exec('ALTER TABLE entries ADD COLUMN weight REAL') }
 * Never change, move or remove one that was released: it will not run again. Only add to the
 * database, so the previous version of the app still works when a release is rolled back.
 */
export const MIGRATIONS: Migration[] = [
	{ name: 'everything up to January 2027', up: createSchema },
	{ name: 'people can manage the group', up: (database) => database.exec('ALTER TABLE people ADD COLUMN is_manager INTEGER NOT NULL DEFAULT 0') },
	{
		name: 'reactions and replies to the photos of a set',
		// No foreign keys, for the same reason as feed_reactions. A photo is a row of set_photos.
		up: (database) =>
			database.exec(`
				CREATE TABLE set_reactions (
					photo_id INTEGER NOT NULL,
					person_id INTEGER NOT NULL,
					emoji TEXT NOT NULL,
					PRIMARY KEY (photo_id, person_id)
				);
				CREATE TABLE set_replies (
					id INTEGER PRIMARY KEY AUTOINCREMENT,
					photo_id INTEGER NOT NULL,
					person_id INTEGER NOT NULL,
					text TEXT NOT NULL,
					created_at TEXT NOT NULL DEFAULT (datetime('now'))
				);
				CREATE INDEX idx_set_replies_photo ON set_replies(photo_id);
			`)
	}
];

/** Keeps the database as it was before the last change next to it, in case that change was a mistake. */
function keepCopy(database: DatabaseType): void {
	const copy = `${database.name}.before-migration`;
	rmSync(`${copy}.part`, { force: true });
	database.prepare('VACUUM INTO ?').run(`${copy}.part`);
	renameSync(`${copy}.part`, copy);
}

/** Brings the database up to date. A migration is done completely or not at all. */
export function migrate(database: DatabaseType, migrations = MIGRATIONS): void {
	const version = database.pragma('user_version', { simple: true }) as number;
	if (version > migrations.length) {
		console.warn(`⚠️  The database is at version ${version}, this app only knows ${migrations.length}. Was a release rolled back?`);
		return;
	}
	if (version === migrations.length) return;

	const isNew = !database.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'seasons'`).get();
	if (!isNew && !database.memory) keepCopy(database);
	migrations.slice(version).forEach(({ name, up }, i) => {
		database.transaction(() => {
			up(database);
			database.pragma(`user_version = ${version + i + 1}`);
		})();
		console.log(`🔧 Database version ${version + i + 1}: ${name}`);
	});
}
