import { daysInYear, seasonDayOfYear } from '$lib/seasonRules';

export interface Standing {
	name: string;
	emoji: string;
	own: boolean;
	/** Null until they set one */
	goal: number | null;
	sport: number;
	week: number;
	cake: number;
}

/** `goal` is first: everybody chose their own, so everybody can win that one. */
export const BOARDS = ['goal', 'week', 'total', 'cake'] as const;
export type Board = (typeof BOARDS)[number];

/** What a board sorts on. Progress is not rounded, so 99.6% is not a goal reached. */
export function scoreOf(row: Standing, board: Board): number {
	if (board === 'goal') return row.goal ? (row.sport / row.goal) * 100 : 0;
	return board === 'week' ? row.week : board === 'total' ? row.sport : row.cake;
}

/** Highest first; equal scores share a place, and without a score you have none yet. */
export function rankBy(rows: Standing[], board: Board): (Standing & { score: number; rank: number | null })[] {
	const scored = rows.map((row) => ({ ...row, score: scoreOf(row, board) })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
	return scored.map((row) => ({ ...row, rank: row.score > 0 ? scored.findIndex((other) => other.score === row.score) + 1 : null }));
}

/** How many times a week it takes from now on, or null when the goal is reached or the year is over. */
export function neededPerWeek(row: Standing, year: number, now = new Date()): number | null {
	if (!row.goal || row.sport >= row.goal || now.getFullYear() !== year) return null;
	const daysLeft = daysInYear(year) - seasonDayOfYear(year, now) + 1;
	return ((row.goal - row.sport) / daysLeft) * 7;
}

/** Sessions ahead of (or behind, negative) an even spread over the year */
export function aheadOfPlan(row: Standing, year: number, now = new Date()): number {
	return row.goal ? Math.trunc(row.sport - (row.goal * seasonDayOfYear(year, now)) / daysInYear(year)) : 0;
}
