import { formatDay } from '#lib/dates.ts';
import { getDateLocale, getLocale, getT, L } from '#lib/stores/locale.svelte.ts';
import { canonicalSportTag, findSport, LEGACY_SPORT_DISPLAY } from '#lib/sports.ts';
import { isCake, isSporting } from '#lib/metrics.ts';

// Call these from markup or $derived: they follow the chosen language.

export function num(value: number): string {
	return value.toLocaleString(getDateLocale(), { maximumFractionDigits: 1 });
}

/** Formats a YYYY-MM-DD date. Parsed as UTC, so the day never shifts with the time zone. */
export function day(iso: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
	return formatDay(new Date(`${iso.slice(0, 10)}T00:00:00Z`), getDateLocale(), { ...options, timeZone: 'UTC' });
}

export function monthName(index: number, style: 'long' | 'short' | 'narrow' = 'long'): string {
	return formatDay(new Date(Date.UTC(2024, index, 1)), getDateLocale(), { month: style, timeZone: 'UTC' });
}

/** 0 is Monday */
export function weekdayName(index: number, style: 'long' | 'short' = 'short'): string {
	return formatDay(new Date(Date.UTC(2024, 0, 1 + index)), getDateLocale(), { weekday: style, timeZone: 'UTC' });
}

/** What a score in this metric counts, without the number: "keer gesport", "taarten" */
export function unit(metric: string, count: number | null): string {
	if (isSporting(metric)) return L('keer gesport', count === 1 ? 'workout' : 'workouts');
	if (isCake(metric)) return count === 1 ? L('taart', 'cake') : L('taarten', 'cakes');
	return L('keer', count === 1 ? 'time' : 'times');
}

export function days(count: number): string {
	return `${num(count)} ${count === 1 ? L('dag', 'day') : L('dagen', 'days')}`;
}

export function weeks(count: number): string {
	return `${num(count)} ${count === 1 ? L('week', 'week') : L('weken', 'weeks')}`;
}

const LEGACY_SPORT_NL: Record<string, string> = { walking: 'Wandelen', fitness: 'Fitness' };

export function sport(rawTag: string): { emoji: string; name: string } {
	const tag = canonicalSportTag(rawTag);
	const known = findSport(tag);
	if (known) return { emoji: known.emoji, name: getT().sports[known.translationKey] ?? known.englishLabel };
	const legacy = LEGACY_SPORT_DISPLAY[tag];
	if (legacy) return { emoji: legacy.emoji, name: getLocale() === 'nl' ? (LEGACY_SPORT_NL[tag] ?? legacy.englishLabel) : legacy.englishLabel };
	const words = tag.replaceAll('-', ' ');
	return { emoji: '🏅', name: words.charAt(0).toUpperCase() + words.slice(1) };
}

/** An entry holds one sport, but old rows can contain a JSON list or a comma-separated one. */
export function firstTag(tags: string | null | undefined): string | null {
	const raw = tags?.trim();
	if (!raw) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		const first = Array.isArray(parsed) ? parsed[0] : parsed;
		return first ? canonicalSportTag(String(first)) : null;
	} catch {
		return canonicalSportTag(raw.split(',')[0]) || null;
	}
}
