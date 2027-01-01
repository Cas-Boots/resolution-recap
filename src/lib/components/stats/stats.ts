import { formatDay } from '$lib/dates';
import { getRank } from '$lib/ranking';
import { translateMetric } from '$lib/i18n';
import { isCake, metricEmoji } from '$lib/metrics';
import { getDateLocale, getLocale, L } from '$lib/stores/locale.svelte';
import type { PageData } from '../../../routes/stats/$types';

/** Everything /stats loads once there is a season. */
export type StatsData = Extract<PageData, { season: { year: number } }>;
export type Metric = StatsData['metrics'][number];
export type Person = StatsData['people'][number];

export const isSport = (name: string) => name.toLowerCase() === 'sporting';

export function metricLabel(metric: { name: string; name_nl?: string | null }): string {
	return translateMetric(metric.name, getLocale(), metric.name_nl);
}

export function metricTitle(metric: Metric): string {
	return `${metricEmoji(metric.name, metric.emoji)} ${metricLabel(metric)}`;
}

/** "1 keer" / "1 time" */
export function times(count: number): string {
	return L(`${count} keer`, count === 1 ? '1 time' : `${count} times`);
}

export function days(count: number): string {
	return L(count === 1 ? '1 dag' : `${count} dagen`, count === 1 ? '1 day' : `${count} days`);
}

export function decimal(value: number): string {
	return value.toLocaleString(getDateLocale(), { maximumFractionDigits: 1 });
}

/** Parse YYYY-MM-DD as a local date (new Date(iso) would be UTC). */
export function parseDate(iso: string): Date {
	const [year, month, day = 1] = iso.split('-').map(Number);
	return new Date(year, month - 1, day);
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
	return formatDay(parseDate(iso), getDateLocale(), options);
}

/** month: 0-11 */
export function monthName(month: number, style: 'long' | 'short' | 'narrow' = 'long'): string {
	return formatDay(new Date(2024, month, 1), getDateLocale(), { month: style });
}

/** day: 0 = Monday */
export function weekdayName(day: number, style: 'long' | 'short' | 'narrow' = 'long'): string {
	return formatDay(new Date(2024, 0, 1 + day), getDateLocale(), { weekday: style });
}

export interface RankRow {
	id: number;
	name: string;
	emoji: string;
	count: number;
	rank: number;
}

/** Everyone for one metric, highest first. Equal counts share a rank. */
export function rankPeople(stats: StatsData['stats'], metricId: number): RankRow[] {
	const rows = stats
		.filter((s) => s.metric_id === metricId)
		.map((s) => ({ id: s.person_id, name: s.person_name, emoji: s.person_emoji || '👤', count: s.count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
	return rows.map((row, i) => ({ ...row, rank: getRank(i, rows, (r) => r.count) }));
}

export function joinNames(names: string[]): string {
	return new Intl.ListFormat(getDateLocale()).format(names);
}

/**
 * Background and text for a cell in a heat table: three steps, empty cells stay plain.
 * Whole class names, so Tailwind finds them.
 */
export function heatClass(count: number, max: number, metricName = ''): string {
	if (count <= 0) return 'bg-gray-100 text-gray-500';
	const step = Math.min(3, Math.ceil((count / max) * 3));
	if (isCake(metricName)) {
		return ['bg-berry-200 text-gray-900', 'bg-berry-300 text-gray-900', 'bg-berry-600 text-surface'][step - 1];
	}
	return ['bg-brand-200 text-gray-900', 'bg-brand-300 text-gray-900', 'bg-brand-600 text-surface'][step - 1];
}
