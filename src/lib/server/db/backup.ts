import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import Database from 'better-sqlite3';
import { BOARD_GAME_KEEPER } from './boardGameKeeper';
import { getBoardGameKeeperId } from './boardGames';
import { db } from './connection';
import { loadCustomSports } from './customSportsCache';
import { getAllPeople } from './people';
import { removePersonPin } from './pins';
import { splitLegacySportEntries } from './schema';
import { assignBoardGameKeeper } from './seed';

interface BackupTable {
	name: string;
	/** Came later: a backup from before it must not wipe what is there */
	keepIfMissing?: true;
	/** Says what is wrong with a row, if anything */
	check?: (row: Row) => string | undefined;
}

/**
 * What is in a backup, in the order in which it is put back: a table comes after those it refers to.
 * A new table belongs here or in NOT_IN_BACKUP; a test checks that. Columns need no work.
 */
export const BACKUP_TABLES: BackupTable[] = [
	{ name: 'seasons' },
	{ name: 'people' },
	{ name: 'metrics' },
	{ name: 'entries' },
	{ name: 'entry_audit' },
	{ name: 'goals', check: (row) => (Number.isInteger(row.target) && Number(row.target) >= 1 ? undefined : 'target must be a whole number') },
	{ name: 'achievements' },
	{ name: 'countries_visited' },
	{ name: 'custom_sports' },
	{ name: 'entry_photos' },
	{ name: 'entry_votes' },
	{ name: 'feed_reactions' },
	{ name: 'feed_replies' },
	{ name: 'feed_views' },
	{ name: 'photo_sets', keepIfMissing: true },
	{ name: 'set_photos', keepIfMissing: true },
	{ name: 'set_reactions', keepIfMissing: true },
	{ name: 'set_replies', keepIfMissing: true },
	{ name: 'board_games', keepIfMissing: true },
	{ name: 'board_game_names', keepIfMissing: true },
	{ name: 'board_game_plays', keepIfMissing: true },
	{ name: 'board_game_players', keepIfMissing: true },
	{ name: 'board_game_messages', keepIfMissing: true },
	{ name: 'board_game_distinct', keepIfMissing: true }
];

/** Secrets and things that only mean something on this server */
export const NOT_IN_BACKUP = ['settings', 'push_subscriptions', 'reminders_sent', 'photo_backups'];

type Row = Record<string, string | number | null>;
/** What exportAllData() makes. Older backups have fewer tables and columns. */
export type ImportData = Partial<Record<string, Row[]>>;

const EXPORT_VERSION = 2;

export function exportAllData() {
	return {
		exportSchemaVersion: EXPORT_VERSION,
		...Object.fromEntries(BACKUP_TABLES.map(({ name }) => [name, db.prepare(`SELECT * FROM ${name}`).all()])),
		settings: db.prepare('SELECT key, updated_at FROM settings').all(), // Never the values: PINs and keys
		exportedAt: new Date().toISOString()
	};
}

/** Rows that don't fit are left out and reported; the rest is imported. */
function importTable({ name, check }: BackupTable, rows: Row[], errors: string[]): number {
	const columns = db.pragma(`table_info(${name})`) as { name: string }[];
	let count = 0;
	for (const row of rows) {
		try {
			const wrong = check?.(row);
			if (wrong) throw new Error(wrong);
			// Columns from a newer version are ignored, missing ones get their default
			const known = columns.map((c) => c.name).filter((column) => row[column] !== undefined);
			db.prepare(`INSERT OR REPLACE INTO ${name} (${known.join(', ')}) VALUES (${known.map(() => '?').join(', ')})`).run(known.map((column) => row[column]));
			count++;
		} catch (e) {
			errors.push(`${name} ${row?.id ?? ''}: ${(e as Error).message}`);
		}
	}
	return count;
}

/** A PIN belongs to a person id; drop it if that id now is somebody else */
function dropPinsOfOthers(before: { id: number; name: string }[]): void {
	const names = new Map(getAllPeople().map((p) => [p.id, p.name]));
	for (const person of before) {
		if (names.get(person.id) === person.name) continue;
		removePersonPin(person.id);
		if (person.id === getBoardGameKeeperId()) db.prepare('DELETE FROM settings WHERE key = ?').run(BOARD_GAME_KEEPER);
	}
}

/** All or nothing, apart from single rows that don't fit. `replace` empties the tables first. */
export function importAllData(data: ImportData, mode: 'merge' | 'replace' = 'merge'): { success: boolean; imported: Record<string, number>; errors: string[] } {
	const imported: Record<string, number> = {};
	const errors: string[] = [];
	try {
		db.transaction(() => {
			const peopleBefore = getAllPeople();
			if (mode === 'replace') {
				for (const { name, keepIfMissing } of BACKUP_TABLES.toReversed()) {
					if (data[name] || !keepIfMissing) db.exec(`DELETE FROM ${name}`);
				}
			}
			for (const table of BACKUP_TABLES) {
				const rows = data[table.name];
				if (rows?.length) imported[table.name] = importTable(table, rows, errors);
			}
			splitLegacySportEntries(db);
			dropPinsOfOthers(peopleBefore);
			assignBoardGameKeeper(db);
		})();
		loadCustomSports(db);
		return { success: true, imported, errors };
	} catch (e) {
		return { success: false, imported: {}, errors: [...errors, (e as Error).message] };
	}
}

/** A gzipped copy of the database. It leaves the server, so without PINs, invite link, keys or addresses of phones. */
export async function backupDatabase(): Promise<{ file: Buffer; rowCounts: Record<string, number> }> {
	const temp = path.join(tmpdir(), `backup-${randomUUID()}.db`);
	try {
		await db.backup(temp);
		const copy = new Database(temp);
		const rowCounts: Record<string, number> = {};
		try {
			copy.pragma('journal_mode = DELETE');
			// VACUUM, because deleted rows otherwise stay readable in the file
			copy.exec(`DELETE FROM settings WHERE key != 'season_2027_started'; DELETE FROM push_subscriptions; VACUUM`);
			for (const { name } of BACKUP_TABLES) rowCounts[name] = copy.prepare(`SELECT COUNT(*) FROM ${name}`).pluck().get() as number;
		} finally {
			copy.close();
		}
		return { file: await promisify(gzip)(readFileSync(temp)), rowCounts };
	} finally {
		for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(temp + suffix, { force: true });
	}
}
