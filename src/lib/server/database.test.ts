import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';

const folder = mkdtempSync(path.join(tmpdir(), 'recap-'));
process.env.DB_PATH = path.join(folder, 'test.db');
const db = await import('./db');
const { MIGRATIONS, migrate } = await import('./db/migrations');
const { BACKUP_TABLES, NOT_IN_BACKUP } = await import('./db/backup');

vi.spyOn(console, 'log').mockImplementation(() => {});
vi.spyOn(console, 'warn').mockImplementation(() => {});

const version = (database: Database.Database) => database.pragma('user_version', { simple: true });
const add = (name: string) => ({ name, up: (database: Database.Database) => void database.exec(`CREATE TABLE ${name} (id INTEGER)`) });

describe('migrations', () => {
	it('bring a database from before they were numbered up to date, and keep its data', () => {
		const file = path.join(folder, 'old.db');
		const old = new Database(file);
		MIGRATIONS[0].up(old);
		old.exec(`INSERT INTO people (name) VALUES ('Iemand')`);
		expect(version(old)).toBe(0);
		migrate(old);
		expect(version(old)).toBe(MIGRATIONS.length);
		expect(old.prepare('SELECT name, is_manager FROM people').all()).toEqual([{ name: 'Iemand', is_manager: 0 }]);
		expect(existsSync(`${file}.before-migration`)).toBe(true);
	});

	it('run once', () => {
		const database = new Database(':memory:');
		const steps = [add('a')];
		migrate(database, steps);
		migrate(database, steps);
		migrate(database, [...steps, add('b')]);
		expect(version(database)).toBe(2);
	});

	it('change nothing when one fails', () => {
		const database = new Database(':memory:');
		const broken = {
			name: 'broken',
			up: (d: Database.Database) => {
				d.exec('CREATE TABLE half (id INTEGER)');
				throw new Error('no');
			}
		};
		expect(() => migrate(database, [add('a'), broken])).toThrow('no');
		expect(version(database)).toBe(1);
		expect(database.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'half'`).get()).toBeUndefined();
	});

	it('leave a newer database alone, for when a release is rolled back', () => {
		const database = new Database(':memory:');
		database.pragma('user_version = 9');
		migrate(database, [add('a')]);
		expect(version(database)).toBe(9);
	});
});

describe('the backup', () => {
	it('has every table, or says why not', () => {
		const tables = db.db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).pluck().all() as string[];
		const known = [...BACKUP_TABLES.map(({ name }) => name), ...NOT_IN_BACKUP];
		expect(tables.filter((name) => !known.includes(name))).toEqual([]);
	});

	it('gives the same back after restoring it', () => {
		const season = db.getActiveSeason()!;
		const entry = db.createEntry({ seasonId: season.id, personId: 1, metricId: 1, entryDate: '2027-01-02', tags: 'gym', photos: ['a.jpg', 'b.jpg'], caption: 'Hoi', clientId: 'c1' });
		db.setReaction(entry.id, 2, '🔥');
		db.addReply(entry.id, 2, 'Top');
		db.setGoal(season.id, 1, 1, 100);
		db.setManager(1, true);
		const { exportedAt: _before, settings: _s, ...before } = db.exportAllData();
		const copy = JSON.parse(JSON.stringify(before));

		const result = db.importAllData(copy, 'replace');
		expect(result.errors).toEqual([]);
		const { exportedAt: _after, settings: _t, ...after } = db.exportAllData();
		expect(after).toEqual(before);
	});
});
