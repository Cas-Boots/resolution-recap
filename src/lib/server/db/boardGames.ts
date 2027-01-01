import { findCatalogueGame, gameKey } from '$lib/boardGames';
import { db } from './connection';
import { BOARD_GAME_KEEPER } from './seed';
import { getSetting } from './settings';

export const BOARD_GAME_TABLES = [
	['board_games', ['id', 'name', 'created_at']],
	['board_game_names', ['key', 'game_id', 'name']],
	['board_game_plays', ['id', 'game_id', 'played_on', 'times', 'created_at', 'deleted_at']],
	['board_game_players', ['play_id', 'person_id']],
	['board_game_messages', ['key']],
	['board_game_distinct', ['a', 'b']]
] as const;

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
