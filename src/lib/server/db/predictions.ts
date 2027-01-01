import { forecastTotal } from '#lib/forecast.ts';
import { daysInYear } from '#lib/seasonRules.ts';
import { db } from './connection';
import { getPreviousSportingSeason, normalizeName } from './history';
import { getSeasonById } from './seasons';

/** Workouts a day to expect from somebody, from last season. New people get the average of the group. */
export function getUsualPace(year: number, personName: string): number {
	const previous = getPreviousSportingSeason(year);
	const scores = previous?.results.flatMap((r) => r.score ?? []) ?? [];
	if (!previous || scores.length === 0) return 0;
	const own = previous.results.find((r) => normalizeName(r.person_name) === normalizeName(personName))?.score;
	return (own ?? scores.reduce((sum, n) => sum + n, 0) / scores.length) / daysInYear(previous.year);
}

// Forecast from this year's entries and last season, see src/lib/forecast.ts
export interface Prediction {
	person_name: string;
	person_emoji: string;
	current_score: number;
	days_elapsed: number;
	daily_average: number;
	projected_final: number;
	/** The total ends up between these four times out of five */
	projected_low: number;
	projected_high: number;
	projected_rank: number;
	confidence: 'low' | 'medium' | 'high';
	comparison_to_previous: {
		year: number;
		would_beat: boolean;
		difference: number;
	} | null;
}

export function getPredictions(seasonId: number, currentDayOfYear: number): Prediction[] {
	const sportingMetric = db.prepare('SELECT id FROM metrics WHERE LOWER(name) = ?').get('sporting') as { id: number } | undefined;
	if (!sportingMetric) return [];
	
	const currentStats = db.prepare(`
		SELECT p.name as person_name, p.emoji as person_emoji, COUNT(*) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		GROUP BY p.id
	`).all(seasonId, sportingMetric.id) as { person_name: string; person_emoji: string; count: number }[];
	
	const season = getSeasonById(seasonId);
	if (!season) return [];
	const previousSeason = getPreviousSportingSeason(season.year);
	
	const predictions: Prediction[] = currentStats.map(stat => {
		const dailyAvg = stat.count / currentDayOfYear;
		const total = forecastTotal({ count: stat.count, dayOfYear: currentDayOfYear, year: season.year, usual: getUsualPace(season.year, stat.person_name) });
		const projectedFinal = total.expected;
		const historical = previousSeason?.results.find(r => normalizeName(r.person_name) === normalizeName(stat.person_name));
		const previousScore = historical?.score ?? null;
		
		// Confidence based on days elapsed
		let confidence: 'low' | 'medium' | 'high' = 'low';
		if (currentDayOfYear >= 90) confidence = 'medium';
		if (currentDayOfYear >= 180) confidence = 'high';
		
		return {
			person_name: stat.person_name,
			person_emoji: stat.person_emoji,
			current_score: stat.count,
			days_elapsed: currentDayOfYear,
			daily_average: Math.round(dailyAvg * 100) / 100,
			projected_final: projectedFinal,
			projected_low: total.low,
			projected_high: total.high,
			projected_rank: 0, // Will be set after sorting
			confidence,
			comparison_to_previous: previousSeason && previousScore !== null ? {
				year: previousSeason.year,
				would_beat: projectedFinal > previousScore,
				difference: projectedFinal - previousScore
			} : null
		};
	});
	
	// Sort by projected final and assign ranks
	predictions.sort((a, b) => b.projected_final - a.projected_final);
	predictions.forEach((p, i) => p.projected_rank = i + 1);
	
	return predictions;
}
