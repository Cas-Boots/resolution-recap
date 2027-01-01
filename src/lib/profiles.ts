import type { Log } from '$lib/yearStory';

export type Trait = 'weekend' | 'weekday' | 'january' | 'summer' | 'finish' | 'steady' | 'variety' | 'specialist' | 'cake' | 'double';

export interface Profile {
	person: number;
	trait: Trait;
	/** What it is based on: a share from 0 to 1, or a number for `variety` and `double` */
	value: number;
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

/** What sets everybody apart from the rest. Everybody gets another title, the clearest one first. */
export function profiles(logs: Log[], people: number, year: number, days: number): Profile[] {
	const all = Array.from({ length: people }, (_, i) => habits(logs, i, year, days)).filter((h) => h.count >= MIN_WORKOUTS);
	if (all.length < 2) return [];
	const scored = (Object.keys(all[0].traits) as Trait[]).flatMap((trait) => {
		const values = all.map((h) => h.traits[trait]!);
		const middle = mean(values);
		const spread = Math.sqrt(mean(values.map((v) => (v - middle) ** 2)));
		return spread > 0 ? all.map((h, i) => ({ habit: h, trait, value: values[i], score: (values[i] - middle) / spread })) : [];
	});
	const found: Profile[] = [];
	for (const { habit, trait, value } of scored.filter((s) => s.score > 0 && s.value > 0).sort((a, b) => b.score - a.score)) {
		if (found.some((p) => p.person === habit.person || p.trait === trait)) continue;
		found.push({ person: habit.person, trait, value, weekday: habit.weekday, sport: habit.sport });
	}
	return found.sort((a, b) => a.person - b.person);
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
