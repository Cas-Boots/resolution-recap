import { db } from './connection';
import type { Season } from './types';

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
