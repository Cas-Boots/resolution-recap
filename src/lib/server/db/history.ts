import { daysInYear } from '$lib/seasonRules';
import { db } from './connection';
import { getActiveSeason, getAllSeasons } from './seasons';

// Historical seasons data - archived final results from previous years
// These are static snapshots since we didn't have full tracking back then
export interface HistoricalSeasonResult {
	person_name: string;
	person_emoji: string;
	score: number | null; // null means no information
	rank: number;
}

export interface HistoricalSeason {
	year: number;
	name: string;
	metric: string;
	metric_emoji: string;
	description: string;
	results: HistoricalSeasonResult[];
}

// Static historical data - these are final results from past seasons
export const HISTORICAL_SEASONS: HistoricalSeason[] = [
	{
		year: 2025,
		name: 'Season 2025',
		metric: 'Sporting',
		metric_emoji: '🏃',
		description: 'Our first year tracking sporting activities for the whole group!',
		results: [
			{ person_name: 'Cas', person_emoji: '🎯', score: 147, rank: 1 },
			{ person_name: 'Liz', person_emoji: '✨', score: 77, rank: 2 },
			{ person_name: 'Bas', person_emoji: '🚀', score: 71, rank: 3 },
			{ person_name: 'Joris', person_emoji: '🦁', score: 67, rank: 4 },
			{ person_name: 'Eva', person_emoji: '🌸', score: 44, rank: 5 },
			{ person_name: 'Rik', person_emoji: '🎸', score: 20, rank: 6 }
		]
	},
	{
		year: 2024,
		name: 'Season 2024',
		metric: 'Cakes Eaten',
		metric_emoji: '🎂',
		description: 'The original challenge - tracking cakes eaten throughout the year!',
		results: [
			{ person_name: 'Joris', person_emoji: '🦁', score: 33, rank: 1 },
			{ person_name: 'Rik', person_emoji: '🎸', score: 20, rank: 2 },
			{ person_name: 'Cas', person_emoji: '🎯', score: 19.5, rank: 3 },
			{ person_name: 'Liz', person_emoji: '✨', score: 7, rank: 4 },
			{ person_name: 'Eva', person_emoji: '🌸', score: 1, rank: 5 },
			{ person_name: 'Bastiaan', person_emoji: '🚀', score: null, rank: 6 }
		]
	}
];

// Finished seasons, newest first: the static ones plus every tracked season before the active one
export function getHistoricalSeasons(): HistoricalSeason[] {
	const active = getActiveSeason();
	if (!active) return HISTORICAL_SEASONS;

	const tracked = getAllSeasons()
		.filter((s) => s.year < active.year && !HISTORICAL_SEASONS.some((h) => h.year === s.year))
		.map((s): HistoricalSeason => {
			const scores = db.prepare(`
				SELECT p.name as person_name, p.emoji as person_emoji, SUM(LOWER(m.name) = 'sporting') as score
				FROM counted_entries e
				JOIN people p ON p.id = e.person_id
				JOIN metrics m ON m.id = e.metric_id
				WHERE e.season_id = ? AND e.deleted_at IS NULL
				GROUP BY p.id
				ORDER BY score DESC, p.name
			`).all(s.id) as { person_name: string; person_emoji: string; score: number }[];
			return {
				year: s.year,
				name: s.name,
				metric: 'Sporting',
				metric_emoji: '🏃',
				description: 'Tracked all year in this app.',
				results: scores.map((r) => ({ ...r, rank: scores.filter((o) => o.score > r.score).length + 1 }))
			};
		})
		.filter((s) => s.results.length > 0);

	return [...tracked, ...HISTORICAL_SEASONS].sort((a, b) => b.year - a.year);
}

/** The most recent finished sporting season before `year`, used as the comparison baseline. */
export function getPreviousSportingSeason(year: number): HistoricalSeason | undefined {
	return getHistoricalSeasons().find((s) => s.metric === 'Sporting' && s.year < year);
}

// HISTORICAL ANALYTICS & COMPARISON FUNCTIONS

// Normalize names between historical data and current people
export function normalizeName(name: string): string {
	const normalizations: Record<string, string> = {
		'Bastiaan': 'Bas',
		'Bas': 'Bas'
	};
	return normalizations[name] || name;
}

// Previous season's sporting totals, used as baseline for projections
export interface SportingBaseline {
	person_name: string;
	person_emoji: string;
	final_score: number;
}

export function getSportingBaselines(year: number): Map<string, SportingBaseline> {
	const baselines = new Map<string, SportingBaseline>();
	const previous = getPreviousSportingSeason(year);
	
	if (previous) {
		for (const result of previous.results) {
			if (result.score !== null) {
				const normalized = normalizeName(result.person_name);
				baselines.set(normalized, {
					person_name: normalized,
					person_emoji: result.person_emoji,
					final_score: result.score
				});
			}
		}
	}
	
	return baselines;
}

// Legacy badges - championships won in previous seasons
export interface LegacyBadge {
	year: number;
	metric: string;
	metric_emoji: string;
	rank: number;
	score: number | null;
	badge_emoji: string;
	badge_name: string;
}

export function getLegacyBadgesForPerson(personName: string): LegacyBadge[] {
	const normalizedName = normalizeName(personName);
	const badges: LegacyBadge[] = [];
	
	for (const season of getHistoricalSeasons()) {
		const result = season.results.find(r => normalizeName(r.person_name) === normalizedName);
		if (result && result.rank <= 3) {
			const badgeEmoji = result.rank === 1 ? '🏆' : result.rank === 2 ? '🥈' : '🥉';
			const badgeName = result.rank === 1 ? 'Champion' : result.rank === 2 ? 'Runner-up' : 'Bronze';
			badges.push({
				year: season.year,
				metric: season.metric,
				metric_emoji: season.metric_emoji,
				rank: result.rank,
				score: result.score,
				badge_emoji: badgeEmoji,
				badge_name: `${season.metric_emoji} ${badgeName} ${season.year}`
			});
		}
	}
	
	return badges;
}

// All-time leaderboard - aggregate scores across all seasons
export interface AllTimeStats {
	person_name: string;
	person_emoji: string;
	total_score: number;
	championships: number;
	podiums: number;
	seasons_participated: number;
	best_finish: number;
	by_metric: Record<string, number>;
}

export function getAllTimeLeaderboard(): AllTimeStats[] {
	const statsMap = new Map<string, AllTimeStats>();
	
	// Process historical seasons
	for (const season of getHistoricalSeasons()) {
		for (const result of season.results) {
			const name = normalizeName(result.person_name);
			
			if (!statsMap.has(name)) {
				statsMap.set(name, {
					person_name: name,
					person_emoji: result.person_emoji,
					total_score: 0,
					championships: 0,
					podiums: 0,
					seasons_participated: 0,
					best_finish: 999,
					by_metric: {}
				});
			}
			
			const stats = statsMap.get(name)!;
			if (result.score !== null) {
				stats.total_score += result.score;
				stats.by_metric[season.metric] = (stats.by_metric[season.metric] || 0) + result.score;
			}
			if (result.rank === 1) stats.championships++;
			if (result.rank <= 3) stats.podiums++;
			stats.seasons_participated++;
			if (result.rank < stats.best_finish) stats.best_finish = result.rank;
		}
	}
	
	return Array.from(statsMap.values()).sort((a, b) => b.championships - a.championships || b.podiums - a.podiums || b.total_score - a.total_score);
}

// Year-over-year comparison for current season vs historical
export interface YearOverYearComparison {
	person_name: string;
	person_emoji: string;
	current_score: number;
	previous_score: number | null;
	previous_year: number;
	metric: string;
	difference: number | null;
	percentage_change: number | null;
	pace_projection: number;
	on_track_to_beat: boolean;
}

export function getYearOverYearComparison(seasonId: number, currentDayOfYear: number): YearOverYearComparison[] {
	// Get current season stats
	const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId) as { id: number; year: number } | undefined;
	if (!season) return [];
	
	// Get current sporting stats
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const previousSeason = getPreviousSportingSeason(season.year);
	if (!previousSeason) return [];
	
	const comparisons: YearOverYearComparison[] = [];
	const progressRatio = currentDayOfYear / daysInYear(season.year);
	
	for (const current of currentStats) {
		const historical = previousSeason.results.find(r => normalizeName(r.person_name) === normalizeName(current.person_name));
		const previousScore = historical?.score ?? null;
		const expectedAtThisPoint = previousScore !== null ? Math.round(previousScore * progressRatio) : null;
		const projectedFinal = Math.round(current.count / progressRatio);
		
		comparisons.push({
			person_name: current.person_name,
			person_emoji: current.person_emoji,
			current_score: current.count,
			previous_score: previousScore,
			previous_year: previousSeason.year,
			metric: 'Sporting',
			difference: expectedAtThisPoint !== null ? current.count - expectedAtThisPoint : null,
			percentage_change: expectedAtThisPoint !== null && expectedAtThisPoint > 0 
				? Math.round(((current.count - expectedAtThisPoint) / expectedAtThisPoint) * 100) 
				: null,
			pace_projection: projectedFinal,
			on_track_to_beat: previousScore !== null ? projectedFinal > previousScore : true
		});
	}
	
	return comparisons.sort((a, b) => (b.percentage_change ?? 0) - (a.percentage_change ?? 0));
}

// Personal records tracking
export interface PersonalRecord {
	person_name: string;
	person_emoji: string;
	metric: string;
	metric_emoji: string;
	record_year: number;
	record_score: number;
	current_score: number;
	current_pace: number;
	on_track_to_beat: boolean;
	percentage_of_record: number;
}

export function getPersonalRecords(seasonId: number, currentDayOfYear: number): PersonalRecord[] {
	const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId) as { id: number; year: number } | undefined;
	if (!season) return [];
	
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const records: PersonalRecord[] = [];
	const progressRatio = currentDayOfYear / daysInYear(season.year);
	
	// Find personal best for each person from historical data
	const pastSportingSeasons = getHistoricalSeasons().filter(s => s.metric === 'Sporting' && s.year < season.year);
	for (const current of currentStats) {
		const normalizedName = normalizeName(current.person_name);
		let bestScore = 0;
		let bestYear = 0;
		let bestMetric = '';
		let bestMetricEmoji = '';
		
		for (const past of pastSportingSeasons) {
			const sportResult = past.results.find(r => normalizeName(r.person_name) === normalizedName);
			if (sportResult && sportResult.score !== null && sportResult.score > bestScore) {
				bestScore = sportResult.score;
				bestYear = past.year;
				bestMetric = past.metric;
				bestMetricEmoji = past.metric_emoji;
			}
		}
		
		if (bestScore > 0) {
			const projectedFinal = Math.round(current.count / progressRatio);
			records.push({
				person_name: current.person_name,
				person_emoji: current.person_emoji,
				metric: bestMetric,
				metric_emoji: bestMetricEmoji,
				record_year: bestYear,
				record_score: bestScore,
				current_score: current.count,
				current_pace: projectedFinal,
				on_track_to_beat: projectedFinal > bestScore,
				percentage_of_record: Math.round((current.count / bestScore) * 100)
			});
		}
	}
	
	return records.sort((a, b) => b.percentage_of_record - a.percentage_of_record);
}
