import { setCustomSports, type CustomSport } from '#lib/sports.ts';
import type { Database as DatabaseType } from 'better-sqlite3';

// Sports people add themselves: they can log with a new sport right away, the admin sorts it out later
export function loadCustomSports(database: DatabaseType): void {
	setCustomSports(database.prepare(`SELECT value, name, emoji, status FROM custom_sports WHERE status != 'merged' ORDER BY name`).all() as CustomSport[]);
}
