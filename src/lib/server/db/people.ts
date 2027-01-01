import { db } from './connection';
import type { Person } from './types';

export function getActivePeople(): Person[] {
	return db.prepare('SELECT * FROM people WHERE is_active = 1 ORDER BY name').all() as Person[];
}

export function getAllPeople(): Person[] {
	return db.prepare('SELECT * FROM people ORDER BY name').all() as Person[];
}

export function getPerson(id: number): Person | undefined {
	return db.prepare('SELECT * FROM people WHERE id = ?').get(id) as Person | undefined;
}

// Pool of unique emojis for auto-assignment
const EMOJI_POOL = [
	'🎯', '🦁', '🌸', '🎸', '✨', '🚀', '🌟', '🎨', '🦋', '🌈',
	'🔥', '💎', '🎭', '🎪', '🎬', '🎤', '🎵', '🏆', '⚡', '🌺',
	'🦊', '🐼', '🦄', '🐉', '🦅', '🐬', '🦎', '🦜', '🐙', '🦩',
	'🍀', '🌻', '🌴', '🍄', '🌵', '🍁', '🌊', '❄️', '🌙', '☀️',
	'🎲', '🎰', '🎳', '🎱', '🏀', '⚽', '🎾', '🏐', '🎿', '🏄'
];

function getNextUniqueEmoji(): string {
	const usedEmojis = db.prepare('SELECT emoji FROM people').all() as { emoji: string }[];
	const usedSet = new Set(usedEmojis.map(p => p.emoji));
	
	for (const emoji of EMOJI_POOL) {
		if (!usedSet.has(emoji)) {
			return emoji;
		}
	}
	// If all pool emojis are used, return a random one from extended set
	const fallback = ['🔮', '💫', '🌠', '🎆', '🎇', '🧨', '🎁', '🎀', '🪄', '🧸'];
	return fallback[Math.floor(Math.random() * fallback.length)];
}

export function createPerson(name: string, emoji?: string): Person {
	// Auto-assign unique emoji if not provided or if default
	const finalEmoji = (!emoji || emoji === '👤') ? getNextUniqueEmoji() : emoji;
	const result = db.prepare('INSERT INTO people (name, emoji) VALUES (?, ?)').run(name, finalEmoji);
	return db.prepare('SELECT * FROM people WHERE id = ?').get(result.lastInsertRowid) as Person;
}

export function updatePerson(id: number, name: string, isActive: boolean, emoji?: string): void {
	if (emoji !== undefined) {
		db.prepare('UPDATE people SET name = ?, is_active = ?, emoji = ? WHERE id = ?').run(name, isActive ? 1 : 0, emoji, id);
	} else {
		db.prepare('UPDATE people SET name = ?, is_active = ? WHERE id = ?').run(name, isActive ? 1 : 0, id);
	}
}

/** Managers run the group, next to taking part in it. */
export function setManager(id: number, isManager: boolean): void {
	db.prepare('UPDATE people SET is_manager = ? WHERE id = ?').run(isManager ? 1 : 0, id);
}

export function setPersonPhoto(id: number, photo: string | null): void {
	db.prepare('UPDATE people SET photo = ? WHERE id = ?').run(photo, id);
}
