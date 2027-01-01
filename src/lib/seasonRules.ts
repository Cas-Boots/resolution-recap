// Rules that apply from season 2027 onwards. Shared by server (enforcement) and client (UI hints).
// Earlier seasons are exempt, so late 2026 entries and 2026 goals keep working as they did.

export type Role = 'tracker' | 'admin' | 'participant';

const RULES_FROM_YEAR = 2027;

/** Every entry needs photo proof. */
export function photoRequired(year: number): boolean {
	return year >= RULES_FROM_YEAR;
}

/** Last day (inclusive, YYYY-MM-DD) on which an existing sporting goal may be changed; null = no limit. */
export function goalChangeDeadline(year: number): string | null {
	return year >= RULES_FROM_YEAR ? `${year}-01-07` : null;
}

/** True once the first week is over. A goal that was never set can still be set once. */
export function goalsLocked(year: number, today: string): boolean {
	const deadline = goalChangeDeadline(year);
	return deadline !== null && today > deadline;
}

/** YYYY-MM-DD in the local time zone (toISOString would give yesterday just after midnight). */
export function localDateString(date = new Date()): string {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}

export function daysInYear(year: number): number {
	return new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
}

/** Day number within the season (1-based), capped at the last day so finished seasons stay correct. */
export function seasonDayOfYear(year: number, now = new Date()): number {
	const days = Math.round(
		(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(year, 0, 1)) / 86400000
	) + 1;
	return Math.min(daysInYear(year), Math.max(1, days));
}

/** True while an entry still needs a (new) photo from the person who logged it. */
export function needsNewPhoto(entry: { photo: string | null; proof_status: string | null; entry_date: string }): boolean {
	return photoRequired(Number(entry.entry_date.slice(0, 4))) && (!entry.photo || entry.proof_status === 'rejected');
}

export const MAX_GOAL = 999;

/** A goal as typed: a whole number from 1 to MAX_GOAL, otherwise null. "12,5" is refused, not rounded. */
export function parseGoal(text: string): number | null {
	const value = /^\d+$/.test(text.trim()) ? Number(text) : 0;
	return value >= 1 && value <= MAX_GOAL ? value : null;
}

/** Codes anyone would try first: one repeated digit, or digits that count up or down. */
export function isEasyPin(pin: string): boolean {
	return /^(\d)\1*$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);
}
