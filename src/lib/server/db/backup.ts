import { BOARD_GAME_TABLES, getBoardGameKeeperId } from './boardGames';
import { db } from './connection';
import { loadCustomSports } from './customSportsCache';
import { getAllPeople } from './people';
import { removePersonPin } from './pins';
import { BOARD_GAME_KEEPER, assignBoardGameKeeper } from './seed';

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
		loadCustomSports(db);
		return { success: true, imported, errors };
	} catch (e) {
		return { success: false, imported, errors: [...errors, (e as Error).message] };
	}
}
