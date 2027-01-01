import { localDateString, seasonDayOfYear } from '$lib/seasonRules';
import { LEGACY_SPORT_DISPLAY, SPORTS, SPORT_ALIASES, allSports, canonicalSportTag } from '$lib/sports';
import { ACHIEVEMENTS, getPersonAchievements } from './achievements';
import { db } from './connection';
import { getActiveMetrics } from './metrics';
import { getActivePeople } from './people';
import { getSeasonById } from './seasons';

// Get weekly comparison stats (this week vs last week)
export function getWeeklyComparison(seasonId: number): { person_id: number; metric_id: number; this_week: number; last_week: number }[] {
	const now = new Date();
	const dayOfWeek = now.getDay(); // 0 = Sunday
	const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
	
	const thisMonday = new Date(now);
	thisMonday.setDate(now.getDate() + mondayOffset);
	thisMonday.setHours(0, 0, 0, 0);
	
	const lastMonday = new Date(thisMonday);
	lastMonday.setDate(thisMonday.getDate() - 7);
	
	const lastSunday = new Date(thisMonday);
	lastSunday.setDate(thisMonday.getDate() - 1);
	
	const thisMondayStr = localDateString(thisMonday);
	const lastMondayStr = localDateString(lastMonday);
	const lastSundayStr = localDateString(lastSunday);
	const todayStr = localDateString(now);
	
	return db.prepare(`
		SELECT 
			p.id as person_id,
			m.id as metric_id,
			COALESCE(SUM(CASE WHEN e.entry_date >= ? AND e.entry_date <= ? THEN 1 ELSE 0 END), 0) as this_week,
			COALESCE(SUM(CASE WHEN e.entry_date >= ? AND e.entry_date <= ? THEN 1 ELSE 0 END), 0) as last_week
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
	`).all(thisMondayStr, todayStr, lastMondayStr, lastSundayStr, seasonId) as { person_id: number; metric_id: number; this_week: number; last_week: number }[];
}

// Get stats filtered by time period
export function getSeasonStatsFiltered(seasonId: number, period: 'today' | 'week' | 'month' | 'all'): { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	const now = new Date();
	let startDate: string;
	
	switch (period) {
		case 'today':
			startDate = localDateString(now);
			break;
		case 'week':
			const dayOfWeek = now.getDay();
			const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
			const monday = new Date(now);
			monday.setDate(now.getDate() + mondayOffset);
			startDate = localDateString(monday);
			break;
		case 'month':
			startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
			break;
		case 'all':
		default:
			startDate = '1970-01-01';
			break;
	}
	
	const endDate = localDateString(now);
	
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.entry_date >= ? AND e.entry_date <= ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId, startDate, endDate) as { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
}

export function getSeasonStats(seasonId: number): { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId) as { person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
}

export function getSeasonStatsInRange(seasonId: number, startDate: string, endDate: string): { person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			p.id as person_id,
			p.name as person_name,
			p.emoji as person_emoji,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM people p
		CROSS JOIN metrics m
		LEFT JOIN counted_entries e ON e.person_id = p.id AND e.metric_id = m.id AND e.season_id = ? AND e.entry_date >= ? AND e.entry_date <= ? AND e.deleted_at IS NULL
		WHERE p.is_active = 1 AND m.is_active = 1
		GROUP BY p.id, m.id
		ORDER BY p.name, m.name
	`).all(seasonId, startDate, endDate) as { person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[];
}

// Stats functions for monthly overview and trends
export function getMonthlyStats(seasonId: number): { month: string; person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			strftime('%Y-%m', e.entry_date) as month,
			p.id as person_id,
			p.name as person_name,
			p.emoji as person_emoji,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		GROUP BY month, p.id, m.id
		ORDER BY month, p.name, m.name
	`).all(seasonId) as { month: string; person_id: number; person_name: string; person_emoji: string; metric_id: number; metric_name: string; count: number }[];
}

export function getDailyStats(seasonId: number): { date: string; person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[] {
	return db.prepare(`
		SELECT 
			e.entry_date as date,
			p.id as person_id,
			p.name as person_name,
			m.id as metric_id,
			m.name as metric_name,
			COUNT(e.id) as count
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.deleted_at IS NULL
		GROUP BY e.entry_date, p.id, m.id
		ORDER BY e.entry_date
	`).all(seasonId) as { date: string; person_id: number; person_name: string; metric_id: number; metric_name: string; count: number }[];
}

// Enhanced stats data for improved stats page
export interface DayOfWeekStats {
	day: string;
	dayIndex: number;
	count: number;
	percentage: number;
}

export interface PersonalBest {
	type: string;
	value: number;
	date?: string;
	details?: string;
}

export interface ConsistencyData {
	person_id: number;
	person_name: string;
	person_emoji: string;
	total_weeks: number;
	active_weeks: number;
	consistency_percentage: number;
	weeks_with_4plus: number;
	longest_gap_days: number;
}

export function getDayOfWeekStats(seasonId: number): DayOfWeekStats[] {
	const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	
	const results = db.prepare(`
		SELECT 
			CAST(strftime('%w', entry_date) AS INTEGER) as day_index,
			COUNT(*) as count
		FROM counted_entries
		WHERE season_id = ? AND deleted_at IS NULL
		GROUP BY day_index
		ORDER BY day_index
	`).all(seasonId) as { day_index: number; count: number }[];
	
	const totalEntries = results.reduce((sum, r) => sum + r.count, 0);
	
	// Fill in all days including zeros
	return dayNames.map((day, index) => {
		const found = results.find(r => r.day_index === index);
		const count = found?.count || 0;
		return {
			day,
			dayIndex: index,
			count,
			percentage: totalEntries > 0 ? Math.round((count / totalEntries) * 100) : 0
		};
	});
}

export function getPersonalBests(seasonId: number): Record<number, PersonalBest[]> {
	const people = getActivePeople();
	const results: Record<number, PersonalBest[]> = {};
	
	for (const person of people) {
		const bests: PersonalBest[] = [];
		
		// Best single day (most entries in one day)
		const bestDay = db.prepare(`
			SELECT entry_date, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY entry_date
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { entry_date: string; count: number } | undefined;
		
		if (bestDay && bestDay.count > 0) {
			bests.push({
				type: 'best_day',
				value: bestDay.count,
				date: bestDay.entry_date,
				details: `${bestDay.count} entries on ${bestDay.entry_date}`
			});
		}
		
		// Best week
		const bestWeek = db.prepare(`
			SELECT strftime('%Y-W%W', entry_date) as week, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY week
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { week: string; count: number } | undefined;
		
		if (bestWeek && bestWeek.count > 0) {
			bests.push({
				type: 'best_week',
				value: bestWeek.count,
				details: `${bestWeek.count} entries in ${bestWeek.week}`
			});
		}
		
		// Best month
		const bestMonth = db.prepare(`
			SELECT strftime('%Y-%m', entry_date) as month, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY month
			ORDER BY count DESC
			LIMIT 1
		`).get(seasonId, person.id) as { month: string; count: number } | undefined;
		
		if (bestMonth && bestMonth.count > 0) {
			bests.push({
				type: 'best_month',
				value: bestMonth.count,
				details: `${bestMonth.count} entries in ${bestMonth.month}`
			});
		}
		
		// Longest gap between entries
		const entries = db.prepare(`
			SELECT DISTINCT entry_date
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			ORDER BY entry_date
		`).all(seasonId, person.id) as { entry_date: string }[];
		
		if (entries.length > 1) {
			let longestGap = 0;
			let gapStart = '';
			let gapEnd = '';
			for (let i = 1; i < entries.length; i++) {
				const prev = new Date(entries[i - 1].entry_date);
				const curr = new Date(entries[i].entry_date);
				const gap = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
				if (gap > longestGap) {
					longestGap = gap;
					gapStart = entries[i - 1].entry_date;
					gapEnd = entries[i].entry_date;
				}
			}
			if (longestGap > 1) {
				bests.push({
					type: 'longest_gap',
					value: longestGap,
					details: `${longestGap} days gap (${gapStart} to ${gapEnd})`
				});
			}
		}
		
		results[person.id] = bests;
	}
	
	return results;
}

export function getConsistencyScores(seasonId: number): ConsistencyData[] {
	const people = getActivePeople();
	const season = getSeasonById(seasonId);
	if (!season) return [];
	
	// Calendar weeks up to today, Monday first, like the %W below
	const daysBefore = (new Date(season.year, 0, 1).getDay() + 6) % 7;
	const totalWeeks = Math.ceil((seasonDayOfYear(season.year) + daysBefore) / 7);
	
	const results: ConsistencyData[] = [];
	
	for (const person of people) {
		// Get weekly entry counts
		const weeklyStats = db.prepare(`
			SELECT strftime('%Y-W%W', entry_date) as week, COUNT(*) as count
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			GROUP BY week
		`).all(seasonId, person.id) as { week: string; count: number }[];
		
		const activeWeeks = weeklyStats.length;
		const weeks4Plus = weeklyStats.filter(w => w.count >= 4).length;
		
		// Get all entry dates for gap calculation
		const entries = db.prepare(`
			SELECT DISTINCT entry_date
			FROM counted_entries
			WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
			ORDER BY entry_date
		`).all(seasonId, person.id) as { entry_date: string }[];
		
		let longestGap = 0;
		if (entries.length > 1) {
			for (let i = 1; i < entries.length; i++) {
				const prev = new Date(entries[i - 1].entry_date);
				const curr = new Date(entries[i].entry_date);
				const gap = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
				longestGap = Math.max(longestGap, gap);
			}
		}
		
		results.push({
			person_id: person.id,
			person_name: person.name,
			person_emoji: person.emoji,
			total_weeks: totalWeeks,
			active_weeks: activeWeeks,
			consistency_percentage: Math.round((activeWeeks / totalWeeks) * 100),
			weeks_with_4plus: weeks4Plus,
			longest_gap_days: longestGap
		});
	}
	
	return results.sort((a, b) => b.consistency_percentage - a.consistency_percentage);
}

// Get sport totals summary
export interface SportTotals {
	tag: string;
	emoji: string;
	total: number;
	percentage: number;
}

export function getSportTotals(seasonId: number): SportTotals[] {
	// Find the "Sporting" metric
	const sportingMetric = getActiveMetrics().find(m => m.name.toLowerCase() === 'sporting');
	if (!sportingMetric) return [];
	
	const rows = db.prepare(`
		SELECT 
			tags,
			COUNT(*) as total
		FROM counted_entries 
		WHERE season_id = ? 
			AND metric_id = ?
			AND deleted_at IS NULL
			AND tags IS NOT NULL
			AND tags != ''
		GROUP BY tags
		ORDER BY total DESC
	`).all(seasonId, sportingMetric.id) as { tags: string; total: number }[];
	
	const normalizeSportTag = (rawTag: string): string => {
		const input = rawTag.trim();
		if (!input) return 'other';

		try {
			const parsed = JSON.parse(input);
			if (Array.isArray(parsed) && parsed.length > 0) {
				const first = parsed.find((tag) => typeof tag === 'string' && tag.trim().length > 0);
				if (typeof first === 'string') {
					return canonicalSportTag(first.trim().toLowerCase());
				}
			}
			if (typeof parsed === 'string' && parsed.trim().length > 0) {
				return canonicalSportTag(parsed.trim().toLowerCase());
			}
		} catch {
			// Non-JSON tag format
		}

		if (input.includes(',')) {
			const first = input.split(',')[0].trim();
			if (first) return canonicalSportTag(first.toLowerCase());
		}

		return canonicalSportTag(input.toLowerCase());
	};

	const totalsByTag = new Map<string, number>();
	for (const row of rows) {
		const normalized = normalizeSportTag(row.tags);
		totalsByTag.set(normalized, (totalsByTag.get(normalized) || 0) + row.total);
	}

	const grandTotal = Array.from(totalsByTag.values()).reduce((sum, value) => sum + value, 0);
	
	// Build sport emoji/display-name maps from the shared source of truth
	const sportEmojis: Record<string, string> = {
		...Object.fromEntries(allSports().map(s => [s.value, s.emoji])),
		...Object.fromEntries(Object.entries(SPORT_ALIASES).map(([alias, canonical]) => {
			const sport = SPORTS.find(s => s.value === canonical);
			return [alias, sport?.emoji ?? '🏃'];
		})),
		...Object.fromEntries(Object.entries(LEGACY_SPORT_DISPLAY).map(([k, v]) => [k, v.emoji])),
	};

	const sportDisplayNames: Record<string, string> = {
		...Object.fromEntries(allSports().map(s => [s.value, s.englishLabel])),
		...Object.fromEntries(Object.entries(SPORT_ALIASES).map(([alias, canonical]) => {
			const sport = SPORTS.find(s => s.value === canonical);
			return [alias, sport?.englishLabel ?? alias];
		})),
		...Object.fromEntries(Object.entries(LEGACY_SPORT_DISPLAY).map(([k, v]) => [k, v.englishLabel])),
	};
	
	return Array.from(totalsByTag.entries())
		.sort(([, totalA], [, totalB]) => totalB - totalA)
		.map(([tag, total]) => ({
			tag: sportDisplayNames[tag] || tag.charAt(0).toUpperCase() + tag.slice(1),
			emoji: sportEmojis[tag] || '🏃',
			total,
			percentage: grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0
		}));
}

// Get XP stats for a person (for leveling system)
export function getPersonXPStats(seasonId: number, personId: number): {
	totalEntries: number;
	longestStreak: number;
	currentStreak: number;
	achievementsUnlocked: { rarity: 'common' | 'rare' | 'epic' | 'legendary' }[];
	goalsCompleted: number;
	goalsExceeded: number;
	uniqueSports: number;
	weeksWithActivity: number;
} {
	// Get total entries
	const entriesResult = db.prepare(`
		SELECT COUNT(*) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
	`).get(seasonId, personId) as { count: number };
	const totalEntries = entriesResult.count;

	// Get unique dates for streak calculation
	const dates = db.prepare(`
		SELECT DISTINCT entry_date
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
		ORDER BY entry_date
	`).all(seasonId, personId) as { entry_date: string }[];

	// Calculate streaks
	let longestStreak = 0;
	let currentStreak = 0;
	if (dates.length > 0) {
		longestStreak = 1;
		currentStreak = 1;
		const today = localDateString();
		const yesterday = localDateString(new Date(Date.now() - 86400000));
		
		for (let i = 1; i < dates.length; i++) {
			const prev = new Date(dates[i - 1].entry_date);
			const curr = new Date(dates[i].entry_date);
			const diff = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
			if (diff === 1) {
				currentStreak++;
				longestStreak = Math.max(longestStreak, currentStreak);
			} else {
				currentStreak = 1;
			}
		}
		
		// Check if current streak is still active
		const lastDate = dates[dates.length - 1].entry_date;
		if (lastDate !== today && lastDate !== yesterday) {
			currentStreak = 0;
		}
	}

	// Get achievements with their rarity
	const achievements = getPersonAchievements(seasonId, personId);
	const achievementsWithRarity = achievements.map(a => {
		const def = ACHIEVEMENTS.find(def => def.key === a.key);
		return { rarity: def?.rarity || 'common' as const };
	});

	// Get goals completion status
	const goals = db.prepare(`
		SELECT g.target, 
			(SELECT COUNT(*) FROM counted_entries e WHERE e.season_id = g.season_id AND e.person_id = g.person_id AND e.metric_id = g.metric_id AND e.deleted_at IS NULL) as current
		FROM goals g
		WHERE g.season_id = ? AND g.person_id = ?
	`).all(seasonId, personId) as { target: number; current: number }[];

	let goalsCompleted = 0;
	let goalsExceeded = 0;
	for (const goal of goals) {
		if (goal.current >= goal.target) {
			goalsCompleted++;
			if (goal.current > goal.target * 1.5) {
				goalsExceeded++;
			}
		}
	}

	// Get unique sports
	const sports = db.prepare(`
		SELECT COUNT(DISTINCT tags) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL AND tags IS NOT NULL AND tags != ''
	`).get(seasonId, personId) as { count: number };
	const uniqueSports = sports.count;

	// Get weeks with activity
	const weeks = db.prepare(`
		SELECT COUNT(DISTINCT strftime('%Y-%W', entry_date)) as count
		FROM counted_entries
		WHERE season_id = ? AND person_id = ? AND deleted_at IS NULL
	`).get(seasonId, personId) as { count: number };
	const weeksWithActivity = weeks.count;

	return {
		totalEntries,
		longestStreak,
		currentStreak,
		achievementsUnlocked: achievementsWithRarity,
		goalsCompleted,
		goalsExceeded,
		uniqueSports,
		weeksWithActivity
	};
}
