import { localDateString } from '#lib/seasonRules.ts';
import { db } from './connection';
import { getActiveMetrics } from './metrics';
import { getActivePeople } from './people';

// Calculate current streak for each person/metric (consecutive days with at least one entry)
export function getStreaksSimple(seasonId: number): { person_id: number; metric_id: number; current_streak: number; longest_streak: number }[] {
	const today = new Date();
	const results: { person_id: number; metric_id: number; current_streak: number; longest_streak: number }[] = [];
	
	// Get all active people and metrics
	const people = db.prepare('SELECT id FROM people WHERE is_active = 1').all() as { id: number }[];
	const metrics = db.prepare('SELECT id FROM metrics WHERE is_active = 1').all() as { id: number }[];
	
	for (const person of people) {
		for (const metric of metrics) {
			// Get all entry dates for this person/metric, ordered descending
			const entries = db.prepare(`
				SELECT DISTINCT entry_date 
				FROM counted_entries 
				WHERE season_id = ? AND person_id = ? AND metric_id = ? AND deleted_at IS NULL
				ORDER BY entry_date DESC
			`).all(seasonId, person.id, metric.id) as { entry_date: string }[];
			
			const entryDates = new Set(entries.map(e => e.entry_date));
			
			// Calculate current streak (from today backwards)
			let currentStreak = 0;
			const checkDate = new Date(today);
			
			// Check if today has an entry, if not check yesterday
			const todayStr = localDateString(checkDate);
			if (!entryDates.has(todayStr)) {
				checkDate.setDate(checkDate.getDate() - 1);
			}
			
			while (true) {
				const dateStr = localDateString(checkDate);
				if (entryDates.has(dateStr)) {
					currentStreak++;
					checkDate.setDate(checkDate.getDate() - 1);
				} else {
					break;
				}
			}
			
			// Calculate longest streak
			let longestStreak = 0;
			let tempStreak = 0;
			const sortedDates = Array.from(entryDates).sort();
			
			for (let i = 0; i < sortedDates.length; i++) {
				if (i === 0) {
					tempStreak = 1;
				} else {
					const prevDate = new Date(sortedDates[i - 1]);
					const currDate = new Date(sortedDates[i]);
					const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
					
					if (diffDays === 1) {
						tempStreak++;
					} else {
						longestStreak = Math.max(longestStreak, tempStreak);
						tempStreak = 1;
					}
				}
			}
			longestStreak = Math.max(longestStreak, tempStreak);
			
			if (currentStreak > 0 || longestStreak > 0) {
				results.push({
					person_id: person.id,
					metric_id: metric.id,
					current_streak: currentStreak,
					longest_streak: longestStreak
				});
			}
		}
	}
	
	return results;
}

// Enhanced streak data structure
export interface StreakData {
	person_id: number;
	person_name: string;
	person_emoji: string;
	// Daily streaks
	current_daily_streak: number;
	longest_daily_streak: number;
	longest_daily_streak_start: string | null;
	longest_daily_streak_end: string | null;
	// Weekly streaks  
	current_weekly_streak: number;
	longest_weekly_streak: number;
	longest_weekly_streak_start: string | null;
	longest_weekly_streak_end: string | null;
	// Monthly streaks
	current_monthly_streak: number;
	longest_monthly_streak: number;
	// Fun stats
	total_entries: number;
	busiest_day: string | null; // Day of week
	busiest_month: string | null;
	first_entry: string | null;
	last_entry: string | null;
	entries_per_week_avg: number;
}

// Streak calculation - returns comprehensive streak data per person per metric
export function getStreaks(seasonId: number, metricId: number): StreakData[] {
	// Get all entries for this metric, ordered by person and date
	const entries = db.prepare(`
		SELECT e.person_id, p.name as person_name, p.emoji as person_emoji, e.entry_date
		FROM counted_entries e
		JOIN people p ON e.person_id = p.id
		WHERE e.season_id = ? AND e.metric_id = ? AND e.deleted_at IS NULL
		ORDER BY e.person_id, e.entry_date
	`).all(seasonId, metricId) as { person_id: number; person_name: string; person_emoji: string; entry_date: string }[];
	
	// Group by person
	const byPerson = new Map<number, { name: string; emoji: string; dates: string[] }>();
	for (const entry of entries) {
		if (!byPerson.has(entry.person_id)) {
			byPerson.set(entry.person_id, { name: entry.person_name, emoji: entry.person_emoji, dates: [] });
		}
		byPerson.get(entry.person_id)!.dates.push(entry.entry_date);
	}
	
	const today = localDateString();
	const results: StreakData[] = [];
	
	for (const [personId, data] of byPerson) {
		// Get unique dates sorted
		const uniqueDates = [...new Set(data.dates)].sort();
		if (uniqueDates.length === 0) {
			results.push(createEmptyStreakData(personId, data.name, data.emoji));
			continue;
		}
		
		// Calculate daily streaks
		const dailyStreaks = calculateDailyStreaks(uniqueDates, today);
		
		// Calculate weekly streaks
		const weeklyStreaks = calculateWeeklyStreaks(uniqueDates);
		
		// Calculate monthly streaks
		const monthlyStreaks = calculateMonthlyStreaks(uniqueDates);
		
		// Calculate fun stats
		const funStats = calculateFunStats(data.dates, uniqueDates);
		
		results.push({
			person_id: personId,
			person_name: data.name,
			person_emoji: data.emoji,
			...dailyStreaks,
			...weeklyStreaks,
			...monthlyStreaks,
			...funStats
		});
	}
	
	// Add people with no entries
	const allPeople = getActivePeople();
	for (const person of allPeople) {
		if (!byPerson.has(person.id)) {
			results.push(createEmptyStreakData(person.id, person.name, person.emoji));
		}
	}
	
	return results.sort((a, b) => a.person_name.localeCompare(b.person_name));
}

function createEmptyStreakData(personId: number, name: string, emoji: string): StreakData {
	return {
		person_id: personId,
		person_name: name,
		person_emoji: emoji,
		current_daily_streak: 0,
		longest_daily_streak: 0,
		longest_daily_streak_start: null,
		longest_daily_streak_end: null,
		current_weekly_streak: 0,
		longest_weekly_streak: 0,
		longest_weekly_streak_start: null,
		longest_weekly_streak_end: null,
		current_monthly_streak: 0,
		longest_monthly_streak: 0,
		total_entries: 0,
		busiest_day: null,
		busiest_month: null,
		first_entry: null,
		last_entry: null,
		entries_per_week_avg: 0
	};
}

function calculateDailyStreaks(uniqueDates: string[], today: string) {
	let currentStreak = 0;
	let longestStreak = 0;
	let longestStart = uniqueDates[0];
	let longestEnd = uniqueDates[0];
	let streak = 1;
	let streakStart = uniqueDates[0];
	
	for (let i = 1; i < uniqueDates.length; i++) {
		const prevDate = new Date(uniqueDates[i - 1]);
		const currDate = new Date(uniqueDates[i]);
		const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
		
		if (diffDays === 1) {
			streak++;
		} else {
			if (streak > longestStreak) {
				longestStreak = streak;
				longestStart = streakStart;
				longestEnd = uniqueDates[i - 1];
			}
			streak = 1;
			streakStart = uniqueDates[i];
		}
	}
	
	// Check final streak
	if (streak > longestStreak) {
		longestStreak = streak;
		longestStart = streakStart;
		longestEnd = uniqueDates[uniqueDates.length - 1];
	}
	
	// Check if current streak is active (includes today or yesterday)
	const lastDate = uniqueDates[uniqueDates.length - 1];
	const lastDateObj = new Date(lastDate);
	const todayObj = new Date(today);
	const diffToToday = Math.round((todayObj.getTime() - lastDateObj.getTime()) / (1000 * 60 * 60 * 24));
	
	if (diffToToday <= 1) {
		currentStreak = streak;
	}
	
	return {
		current_daily_streak: currentStreak,
		longest_daily_streak: longestStreak,
		longest_daily_streak_start: longestStart,
		longest_daily_streak_end: longestEnd
	};
}

// ISO week: starts on Monday and belongs to the year its Thursday is in
export function getWeekKey(date: Date): string {
	const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
	thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
	const year = thursday.getUTCFullYear();
	const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * 86400000)) + 1;
	return `${year}-W${String(week).padStart(2, '0')}`;
}

function calculateWeeklyStreaks(uniqueDates: string[]) {
	const weeks = [...new Set(uniqueDates.map(d => getWeekKey(new Date(d))))].sort();
	
	if (weeks.length === 0) {
		return {
			current_weekly_streak: 0,
			longest_weekly_streak: 0,
			longest_weekly_streak_start: null,
			longest_weekly_streak_end: null
		};
	}
	
	let currentStreak = 0;
	let longestStreak = 1;
	let longestStart = weeks[0];
	let longestEnd = weeks[0];
	let streak = 1;
	let streakStart = weeks[0];
	
	for (let i = 1; i < weeks.length; i++) {
		const [prevYear, prevW] = weeks[i - 1].split('-W').map(Number);
		const [currYear, currW] = weeks[i].split('-W').map(Number);
		
		const isConsecutive = (currYear === prevYear && currW === prevW + 1) || 
			(currYear === prevYear + 1 && prevW >= 52 && currW === 1);
		
		if (isConsecutive) {
			streak++;
		} else {
			if (streak > longestStreak) {
				longestStreak = streak;
				longestStart = streakStart;
				longestEnd = weeks[i - 1];
			}
			streak = 1;
			streakStart = weeks[i];
		}
	}
	
	// Check final streak
	if (streak > longestStreak) {
		longestStreak = streak;
		longestStart = streakStart;
		longestEnd = weeks[weeks.length - 1];
	}
	
	// Check if current streak is active
	const now = new Date();
	const currentWeekKey = getWeekKey(now);
	const lastWeek = weeks[weeks.length - 1];
	const [lastYear, lastW] = lastWeek.split('-W').map(Number);
	const [currYear, currW] = currentWeekKey.split('-W').map(Number);
	
	const isCurrentOrPrevious = lastWeek === currentWeekKey || 
		(currYear === lastYear && currW === lastW + 1) ||
		(currYear === lastYear + 1 && lastW >= 52 && currW === 1);
	
	if (isCurrentOrPrevious) {
		currentStreak = streak;
	}
	
	return {
		current_weekly_streak: currentStreak,
		longest_weekly_streak: longestStreak,
		longest_weekly_streak_start: longestStart,
		longest_weekly_streak_end: longestEnd
	};
}

function calculateMonthlyStreaks(uniqueDates: string[]) {
	const months = [...new Set(uniqueDates.map(d => d.substring(0, 7)))].sort();
	
	if (months.length === 0) {
		return { current_monthly_streak: 0, longest_monthly_streak: 0 };
	}
	
	let currentStreak = 0;
	let longestStreak = 1;
	let streak = 1;
	
	for (let i = 1; i < months.length; i++) {
		const [prevYear, prevM] = months[i - 1].split('-').map(Number);
		const [currYear, currM] = months[i].split('-').map(Number);
		
		const isConsecutive = (currYear === prevYear && currM === prevM + 1) || 
			(currYear === prevYear + 1 && prevM === 12 && currM === 1);
		
		if (isConsecutive) {
			streak++;
		} else {
			longestStreak = Math.max(longestStreak, streak);
			streak = 1;
		}
	}
	longestStreak = Math.max(longestStreak, streak);
	
	// Check if current streak is active
	const now = new Date();
	const currentMonth = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
	const lastMonth = months[months.length - 1];
	const [lastYear, lastM] = lastMonth.split('-').map(Number);
	const [currYear, currM] = currentMonth.split('-').map(Number);
	
	const isCurrentOrPrevious = lastMonth === currentMonth || 
		(currYear === lastYear && currM === lastM + 1) ||
		(currYear === lastYear + 1 && lastM === 12 && currM === 1);
	
	if (isCurrentOrPrevious) {
		currentStreak = streak;
	}
	
	return { current_monthly_streak: currentStreak, longest_monthly_streak: longestStreak };
}

function calculateFunStats(allDates: string[], uniqueDates: string[]) {
	const dayOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	
	// Count by day of week
	const dayCounts: Record<string, number> = {};
	for (const date of allDates) {
		const day = dayOfWeek[new Date(date).getDay()];
		dayCounts[day] = (dayCounts[day] || 0) + 1;
	}
	const busiestDay = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
	
	// Count by month
	const monthCounts: Record<string, number> = {};
	for (const date of allDates) {
		const month = monthNames[new Date(date).getMonth()];
		monthCounts[month] = (monthCounts[month] || 0) + 1;
	}
	const busiestMonth = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
	
	// Calculate entries per week average
	const firstEntry = uniqueDates[0];
	const lastEntry = uniqueDates[uniqueDates.length - 1];
	const weekSpan = Math.max(1, Math.ceil((new Date(lastEntry).getTime() - new Date(firstEntry).getTime()) / (7 * 24 * 60 * 60 * 1000)));
	const entriesPerWeekAvg = Math.round((allDates.length / weekSpan) * 10) / 10;
	
	return {
		total_entries: allDates.length,
		busiest_day: busiestDay,
		busiest_month: busiestMonth,
		first_entry: firstEntry,
		last_entry: lastEntry,
		entries_per_week_avg: entriesPerWeekAvg
	};
}

export function getStreakWarnings(seasonId: number): { person_id: number; person_name: string; person_emoji: string; metric_name: string; metric_emoji: string; current_streak: number; last_entry: string; days_since: number }[] {
	const metrics = getActiveMetrics();
	const warnings: { person_id: number; person_name: string; person_emoji: string; metric_name: string; metric_emoji: string; current_streak: number; last_entry: string; days_since: number }[] = [];
	const today = new Date();
	
	for (const metric of metrics) {
		const streaks = getStreaks(seasonId, metric.id);
		for (const streak of streaks) {
			if (streak.current_daily_streak >= 2 && streak.last_entry) {
				const lastEntry = new Date(streak.last_entry);
				const daysSince = Math.floor((today.getTime() - lastEntry.getTime()) / (1000 * 60 * 60 * 24));
				// Warning if streak is at risk (last entry was today or yesterday but not today)
				if (daysSince === 1) {
					warnings.push({
						person_id: streak.person_id,
						person_name: streak.person_name,
						person_emoji: streak.person_emoji,
						metric_name: metric.name,
						metric_emoji: metric.emoji,
						current_streak: streak.current_daily_streak,
						last_entry: streak.last_entry,
						days_since: daysSince
					});
				}
			}
		}
	}
	
	return warnings;
}
