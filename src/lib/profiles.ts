import type { Log } from '$lib/yearStory';

export type Trait = 'weekend' | 'weekday' | 'january' | 'summer' | 'finish' | 'steady' | 'variety' | 'specialist' | 'cake' | 'double' | 'allround';

export interface Profile {
	person: number;
	trait: Trait;
	/** What it is based on: a share from 0 to 1, or a number for `variety`, `double` and `allround` (workouts) */
	value: number;
	/** The average of the others, for the same weekday or sport */
	others: number;
	/** 0 is Sunday, for `weekday` */
	weekday: number;
	sport: string | null;
}

const MIN_WORKOUTS = 10;
const share = (list: unknown[], all: number) => list.length / Math.max(1, all);

function habits(logs: Log[], person: number, year: number, days: number) {
	const own = logs.filter((l) => l.person === person && !l.cake);
	const weekdayOf = (l: Log) => new Date(year, 0, l.day + 1).getDay();
	const weekdays = Array<number>(7).fill(0);
	const perSport = new Map<string, number>();
	const perDay = new Map<number, number>();
	for (const log of own) {
		weekdays[weekdayOf(log)]++;
		if (log.sport) perSport.set(log.sport, (perSport.get(log.sport) ?? 0) + 1);
		perDay.set(log.day, (perDay.get(log.day) ?? 0) + 1);
	}
	const [sport, most] = [...perSport].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
	const months = (...list: number[]) => share(own.filter((l) => list.includes(l.month)), own.length);
	const cakes = logs.filter((l) => l.person === person && l.cake).length;
	const traits: Partial<Record<Trait, number>> = {
		weekend: (weekdays[0] + weekdays[6]) / Math.max(1, own.length),
		weekday: Math.max(...weekdays) / Math.max(1, own.length),
		steady: new Set(own.map((l) => Math.floor(l.day / 7))).size / Math.ceil(days / 7),
		variety: [...perSport.keys()].filter((s) => s !== 'other').length,
		specialist: most / Math.max(1, own.length),
		cake: cakes / Math.max(1, cakes + own.length),
		double: [...perDay.values()].filter((n) => n > 1).length
	};
	// Only a whole year has seasons to compare
	if (days >= 365) Object.assign(traits, { january: months(0), summer: months(5, 6, 7), finish: months(10, 11) });
	return { person, count: own.length, traits, weekdays, perSport, weekday: weekdays.indexOf(Math.max(...weekdays)), sport };
}

const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

/** Somebody with few workouts stands out by chance, so they count as if they also did this many average ones */
const DOUBT = 20;

/**
 * What sets everybody apart from the rest. Everybody gets another title, divided so that they fit best
 * all together. Who is never above average, or comes after the last title, is `allround`.
 */
export function profiles(logs: Log[], people: number, year: number, days: number): Profile[] {
	const all = Array.from({ length: people }, (_, i) => habits(logs, i, year, days)).filter((h) => h.count >= MIN_WORKOUTS);
	if (all.length < 2) return [];
	const traits = Object.keys(all[0].traits) as Trait[];
	const options = traits.map((trait) => {
		const values = all.map((h) => h.traits[trait]!);
		const middle = mean(values);
		const spread = Math.sqrt(mean(values.map((v) => (v - middle) ** 2)));
		return all.map((h, i) => {
			const rest = all.filter((o) => o !== h);
			const others = mean(rest.map((o) => (trait === 'weekday' ? o.weekdays[h.weekday] / o.count : trait === 'specialist' ? (o.perSport.get(h.sport ?? '') ?? 0) / o.count : o.traits[trait]!)));
			const score = spread > 0 && values[i] > others ? ((values[i] - middle) / spread) * (h.count / (h.count + DOUBT)) : 0;
			return { value: values[i], others, score };
		});
	});

	// Try every division. `used` has one bit for every title, so each situation is worked out only once.
	type Division = { score: number; titles: (number | null)[] };
	const known = new Map<string, Division>();
	function divide(person: number, used: number): Division {
		if (person === all.length) return { score: 0, titles: [] };
		const key = `${person}:${used}`;
		const before = known.get(key);
		if (before) return before;
		const without = divide(person + 1, used);
		let best: Division = { score: without.score, titles: [null, ...without.titles] };
		for (const [t, option] of options.entries()) {
			if (used & (1 << t) || option[person].score <= 0) continue;
			const rest = divide(person + 1, used | (1 << t));
			const score = option[person].score + rest.score;
			if (score > best.score) best = { score, titles: [t, ...rest.titles] };
		}
		known.set(key, best);
		return best;
	}
	return divide(0, 0).titles.map((t, i) => {
		const { person, weekday, sport, count } = all[i];
		if (t === null) return { person, weekday, sport, trait: 'allround', value: count, others: mean(all.filter((_, o) => o !== i).map((h) => h.count)) };
		return { person, weekday, sport, trait: traits[t], value: options[t][i].value, others: options[t][i].others };
	});
}

function cosine(a: number[], b: number[]): number {
	const dot = (x: number[], y: number[]) => x.reduce((sum, n, i) => sum + n * y[i], 0);
	return dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);
}

/** The two whose sports and days of the week look most alike, with the sport they share most */
export function mostAlike(logs: Log[], people: number, year: number, days: number): { pair: [number, number]; sport: string | null } | null {
	const all = Array.from({ length: people }, (_, i) => habits(logs, i, year, days)).filter((h) => h.count >= MIN_WORKOUTS);
	if (all.length < 3) return null; // of two people it says nothing
	const sports = [...new Set(all.flatMap((h) => [...h.perSport.keys()]))];
	let best: { pair: [number, number]; sport: string | null; score: number } | null = null;
	for (const [i, a] of all.entries()) {
		for (const b of all.slice(i + 1)) {
			const mix = (h: typeof a) => sports.map((s) => (h.perSport.get(s) ?? 0) / h.count);
			const score = cosine(mix(a), mix(b)) + cosine(a.weekdays, b.weekdays);
			if (best && score <= best.score) continue;
			const both = (s: string) => Math.min((a.perSport.get(s) ?? 0) / a.count, (b.perSport.get(s) ?? 0) / b.count);
			const sport = sports.filter((s) => s !== 'other' && both(s) > 0).sort((x, y) => both(y) - both(x))[0] ?? null;
			best = { pair: [a.person, b.person], sport, score };
		}
	}
	return best && { pair: best.pair, sport: best.sport };
}
