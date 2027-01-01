import { isSporting } from '#lib/metrics.ts';
import { db } from './connection';
import type { Metric } from './types';

export function getActiveMetrics(): Metric[] {
	return db.prepare('SELECT * FROM metrics WHERE is_active = 1 ORDER BY name').all() as Metric[];
}

export function getAllMetrics(): Metric[] {
	return db.prepare('SELECT * FROM metrics ORDER BY name').all() as Metric[];
}

export function getMetric(id: number): Metric | undefined {
	return db.prepare('SELECT * FROM metrics WHERE id = ?').get(id) as Metric | undefined;
}

export function getSportingMetric(): Metric | undefined {
	return getActiveMetrics().find((m) => isSporting(m.name));
}

// Pool of unique emojis for metrics/activities auto-assignment
const METRIC_EMOJI_POOL = [
	'🏃', '🎂', '📚', '💪', '🎮', '🍕', '🎬', '🎵', '✈️', '🛒',
	'🏋️', '🧘', '🚴', '⛷️', '🏊', '🎯', '🎳', '🎲', '🃏', '♟️',
	'📝', '💻', '📱', '🎨', '📷', '🎤', '🎹', '🥁', '🎻', '🎸',
	'🍳', '🍰', '🍺', '☕', '🍷', '🥗', '🍔', '🌮', '🍣', '🍜',
	'🚗', '🚲', '🏠', '🌳', '🌊', '⛰️', '🏕️', '🎡', '🎢', '🎪'
];

function getNextUniqueMetricEmoji(): string {
	const usedEmojis = db.prepare('SELECT emoji FROM metrics').all() as { emoji: string }[];
	const usedSet = new Set(usedEmojis.map(m => m.emoji));
	
	for (const emoji of METRIC_EMOJI_POOL) {
		if (!usedSet.has(emoji)) {
			return emoji;
		}
	}
	// If all pool emojis are used, return a random one from extended set
	const fallback = ['📈', '📉', '📊', '🔔', '⭐', '💡', '🔧', '🎁', '🏅', '🎖️'];
	return fallback[Math.floor(Math.random() * fallback.length)];
}

export function createMetric(name: string, emoji?: string, nameNl?: string): Metric {
	// Auto-assign unique emoji if not provided or if default
	const finalEmoji = (!emoji || emoji === '📊') ? getNextUniqueMetricEmoji() : emoji;
	const result = db.prepare('INSERT INTO metrics (name, emoji, name_nl) VALUES (?, ?, ?)').run(name, finalEmoji, nameNl || null);
	return db.prepare('SELECT * FROM metrics WHERE id = ?').get(result.lastInsertRowid) as Metric;
}

export function updateMetric(id: number, name: string, isActive: boolean, emoji?: string, nameNl?: string): void {
	if (emoji !== undefined) {
		db.prepare('UPDATE metrics SET name = ?, is_active = ?, emoji = ?, name_nl = ? WHERE id = ?').run(name, isActive ? 1 : 0, emoji, nameNl || null, id);
	} else {
		db.prepare('UPDATE metrics SET name = ?, is_active = ?, name_nl = ? WHERE id = ?').run(name, isActive ? 1 : 0, nameNl || null, id);
	}
}
