import { db } from './connection';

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
