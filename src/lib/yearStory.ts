/** One workout or cake. `person` is the place in the list of people, `day` counts from 0 on 1 January. */
export interface Log {
	person: number;
	day: number;
	month: number;
	sport: string | null;
	cake: boolean;
}

/** Workouts up to and including each day; the first row is the start of the year, all zeros. */
export function cumulative(logs: Log[], people: number, days: number): number[][] {
	const rows = [Array<number>(people).fill(0)];
	const perDay = Array.from({ length: days }, () => Array<number>(people).fill(0));
	for (const log of logs) if (!log.cake && log.day < days) perDay[log.day][log.person]++;
	for (const day of perDay) rows.push(rows.at(-1)!.map((n, i) => n + day[i]));
	return rows;
}

/** In between two days the bars keep growing, so the race runs smoothly. */
export function raceAt(rows: number[][], time: number): { value: number; count: number; place: number }[] {
	const day = Math.min(rows.length - 1, Math.max(0, Math.floor(time)));
	const from = rows[day];
	const to = rows[Math.min(rows.length - 1, day + 1)];
	const values = from.map((n, i) => n + (to[i] - n) * (time - day));
	const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b);
	return values.map((value, i) => ({ value, count: from[i], place: order.indexOf(i) }));
}

/** How often the whole group worked out on each day */
export function perDay(logs: Log[], days: number): number[] {
	const counts = Array<number>(days).fill(0);
	for (const log of logs) if (!log.cake && log.day < days) counts[log.day]++;
	return counts;
}

/** Most frequent first. What does not fit is added up at the end as null. */
export function topSports(logs: Log[], max: number): { sport: string | null; count: number }[] {
	const counts = new Map<string, number>();
	for (const log of logs) if (!log.cake) counts.set(log.sport ?? 'other', (counts.get(log.sport ?? 'other') ?? 0) + 1);
	const all = [...counts].map(([sport, count]) => ({ sport: sport as string | null, count })).sort((a, b) => b.count - a.count);
	if (all.length <= max) return all;
	return [...all.slice(0, max - 1), { sport: null, count: all.slice(max - 1).reduce((sum, s) => sum + s.count, 0) }];
}

/** Workouts of one person in each month */
export function perMonth(logs: Log[], person: number): number[] {
	const months = Array<number>(12).fill(0);
	for (const log of logs) if (!log.cake && log.person === person) months[log.month]++;
	return months;
}

/** At most one photo for every `days` days: the one that got most reactions */
export function highlights<T extends { day: number; love: number }>(photos: T[], days: number): T[] {
	const best = new Map<number, T>();
	for (const photo of photos) {
		const part = Math.floor(photo.day / days);
		const current = best.get(part);
		if (!current || photo.love > current.love) best.set(part, photo);
	}
	return [...best.values()].sort((a, b) => a.day - b.day);
}
