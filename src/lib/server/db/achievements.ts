import { db } from './connection';
import { getGoalsForSeason } from './goals';
import { getActiveMetrics } from './metrics';
import { getWeekKey } from './streaks';

// Achievement definitions
export interface AchievementDef {
	key: string;
	name: string;
	emoji: string;
	description: string;
	rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

export const ACHIEVEMENTS: AchievementDef[] = [
	// Entry milestones
	{ key: 'first_entry', name: 'First Steps', emoji: '👣', description: 'Log your first entry', rarity: 'common' },
	{ key: 'entries_10', name: 'Getting Started', emoji: '🌱', description: 'Log 10 entries', rarity: 'common' },
	{ key: 'entries_25', name: 'Quarter Century', emoji: '🎯', description: 'Log 25 entries', rarity: 'common' },
	{ key: 'entries_50', name: 'Half Century', emoji: '⭐', description: 'Log 50 entries', rarity: 'rare' },
	{ key: 'entries_100', name: 'Century Club', emoji: '💯', description: 'Log 100 entries', rarity: 'epic' },
	{ key: 'entries_200', name: 'Double Century', emoji: '🏆', description: 'Log 200 entries', rarity: 'legendary' },
	
	// Streak achievements
	{ key: 'streak_3d', name: 'Hat Trick', emoji: '🎩', description: '3-day streak', rarity: 'common' },
	{ key: 'streak_7d', name: 'Week Warrior', emoji: '⚔️', description: '7-day streak', rarity: 'rare' },
	{ key: 'streak_14d', name: 'Fortnight Fighter', emoji: '🛡️', description: '14-day streak', rarity: 'epic' },
	{ key: 'streak_30d', name: 'Month Master', emoji: '👑', description: '30-day streak', rarity: 'legendary' },
	
	// Weekly streaks
	{ key: 'weekly_4', name: 'Monthly Regular', emoji: '📅', description: '4 consecutive weeks', rarity: 'common' },
	{ key: 'weekly_8', name: 'Two Month Streak', emoji: '🔥', description: '8 consecutive weeks', rarity: 'rare' },
	{ key: 'weekly_12', name: 'Quarter Champion', emoji: '🏅', description: '12 consecutive weeks', rarity: 'epic' },
	
	// Special achievements
	{ key: 'early_bird', name: 'Early Bird', emoji: '🐦', description: 'Log entries in January', rarity: 'common' },
	{ key: 'consistency_king', name: 'Consistency King', emoji: '🤴', description: 'Log entries every month', rarity: 'legendary' },
	{ key: 'weekend_warrior', name: 'Weekend Warrior', emoji: '🦸', description: 'Most entries on weekends', rarity: 'rare' },
	{ key: 'goal_crusher', name: 'Goal Crusher', emoji: '💪', description: 'Exceed a goal by 50%', rarity: 'epic' },
	{ key: 'perfectionist', name: 'Perfectionist', emoji: '✨', description: 'Hit a goal exactly', rarity: 'rare' },
	{ key: 'all_rounder', name: 'All Rounder', emoji: '🎭', description: 'Log entries for all metrics', rarity: 'common' }
];

// Achievement functions
export interface UnlockedAchievement {
	key: string;
	unlocked_at: string;
}

export function getPersonAchievements(seasonId: number, personId: number): UnlockedAchievement[] {
	return db.prepare(`
		SELECT achievement_key as key, unlocked_at
		FROM achievements
		WHERE season_id = ? AND person_id = ?
		ORDER BY unlocked_at DESC
	`).all(seasonId, personId) as UnlockedAchievement[];
}

export function unlockAchievement(seasonId: number, personId: number, achievementKey: string): boolean {
	try {
		db.prepare(`
			INSERT OR IGNORE INTO achievements (season_id, person_id, achievement_key)
			VALUES (?, ?, ?)
		`).run(seasonId, personId, achievementKey);
		return true;
	} catch {
		return false;
	}
}

export function checkAndUnlockAchievements(seasonId: number, personId: number): string[] {
	const newlyUnlocked: string[] = [];
	const existing = new Set(getPersonAchievements(seasonId, personId).map(a => a.key));
	
	// Get person's entries
	const entries = db.prepare(`
		SELECT e.*, m.name as metric_name
		FROM counted_entries e
		JOIN metrics m ON e.metric_id = m.id
		WHERE e.season_id = ? AND e.person_id = ? AND e.deleted_at IS NULL
		ORDER BY e.entry_date
	`).all(seasonId, personId) as { entry_date: string; metric_name: string }[];
	
	const totalEntries = entries.length;
	const uniqueDates = [...new Set(entries.map(e => e.entry_date))].sort();
	const uniqueMetrics = new Set(entries.map(e => e.metric_name));
	
	// First entry
	if (totalEntries >= 1 && !existing.has('first_entry')) {
		unlockAchievement(seasonId, personId, 'first_entry');
		newlyUnlocked.push('first_entry');
	}
	
	// Entry milestones
	const milestones = [
		{ count: 10, key: 'entries_10' },
		{ count: 25, key: 'entries_25' },
		{ count: 50, key: 'entries_50' },
		{ count: 100, key: 'entries_100' },
		{ count: 200, key: 'entries_200' }
	];
	
	for (const { count, key } of milestones) {
		if (totalEntries >= count && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Daily streaks
	let maxStreak = 1;
	let currentStreak = 1;
	for (let i = 1; i < uniqueDates.length; i++) {
		const prev = new Date(uniqueDates[i - 1]);
		const curr = new Date(uniqueDates[i]);
		const diff = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
		if (diff === 1) {
			currentStreak++;
			maxStreak = Math.max(maxStreak, currentStreak);
		} else {
			currentStreak = 1;
		}
	}
	
	const streakMilestones = [
		{ days: 3, key: 'streak_3d' },
		{ days: 7, key: 'streak_7d' },
		{ days: 14, key: 'streak_14d' },
		{ days: 30, key: 'streak_30d' }
	];
	
	for (const { days, key } of streakMilestones) {
		if (maxStreak >= days && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Weekly streaks
	const weeks = [...new Set(uniqueDates.map(d => getWeekKey(new Date(d))))].sort();
	
	let maxWeeklyStreak = 1;
	let weeklyStreak = 1;
	for (let i = 1; i < weeks.length; i++) {
		const [prevYear, prevW] = weeks[i - 1].split('-W').map(Number);
		const [currYear, currW] = weeks[i].split('-W').map(Number);
		if ((currYear === prevYear && currW === prevW + 1) || (currYear === prevYear + 1 && prevW >= 52 && currW === 1)) {
			weeklyStreak++;
			maxWeeklyStreak = Math.max(maxWeeklyStreak, weeklyStreak);
		} else {
			weeklyStreak = 1;
		}
	}
	
	const weeklyMilestones = [
		{ weeks: 4, key: 'weekly_4' },
		{ weeks: 8, key: 'weekly_8' },
		{ weeks: 12, key: 'weekly_12' }
	];
	
	for (const { weeks: w, key } of weeklyMilestones) {
		if (maxWeeklyStreak >= w && !existing.has(key)) {
			unlockAchievement(seasonId, personId, key);
			newlyUnlocked.push(key);
		}
	}
	
	// Early bird (January entries)
	const hasJanuaryEntry = entries.some(e => e.entry_date.includes('-01-'));
	if (hasJanuaryEntry && !existing.has('early_bird')) {
		unlockAchievement(seasonId, personId, 'early_bird');
		newlyUnlocked.push('early_bird');
	}
	
	// All rounder (entries in all metrics)
	const activeMetrics = getActiveMetrics();
	if (uniqueMetrics.size >= activeMetrics.length && activeMetrics.length > 0 && !existing.has('all_rounder')) {
		unlockAchievement(seasonId, personId, 'all_rounder');
		newlyUnlocked.push('all_rounder');
	}
	
	// Consistency king (entries every month)
	const months = new Set(entries.map(e => e.entry_date.substring(0, 7)));
	if (months.size === 12 && !existing.has('consistency_king')) {
		unlockAchievement(seasonId, personId, 'consistency_king');
		newlyUnlocked.push('consistency_king');
	}
	
	// Goal-based achievements
	const goals = getGoalsForSeason(seasonId).filter(g => g.person_id === personId);
	for (const goal of goals) {
		const metricEntries = entries.filter(e => {
			const metric = activeMetrics.find(m => m.name === e.metric_name);
			return metric?.id === goal.metric_id;
		}).length;
		
		// Perfectionist - hit goal exactly
		if (metricEntries === goal.target && !existing.has('perfectionist')) {
			unlockAchievement(seasonId, personId, 'perfectionist');
			newlyUnlocked.push('perfectionist');
		}
		
		// Goal crusher - exceed by 50%
		if (metricEntries >= goal.target * 1.5 && !existing.has('goal_crusher')) {
			unlockAchievement(seasonId, personId, 'goal_crusher');
			newlyUnlocked.push('goal_crusher');
		}
	}
	
	return newlyUnlocked;
}
