import { isSporting } from '#lib/metrics.ts';
import type { PageServerLoad } from './$types';
import {
	getViewedSeason,
	getSeasonStatsInRange,
	getActiveMetrics,
	getActivePeople,
	getGoalsForSeason,
	getMonthlyStats,
	getStreaks,
	getCountriesStats
} from '#lib/server/db/index.ts';
import { requireManager } from '#lib/server/auth.ts';
import { localDateString } from '#lib/seasonRules.ts';

interface Player {
	name: string;
	emoji: string;
}

interface MetricRef {
	name: string;
	nameNl: string | null;
	emoji: string;
}

export interface Award {
	kind: 'january' | 'lateBloomer' | 'dailyStreak' | 'weeklyStreak' | 'countries' | 'champion';
	metric: MetricRef | null;
	value: number;
	/** More than one on a tie */
	winners: Player[];
}

export interface Question {
	kind: 'bestMonth' | 'total' | 'dailyStreak' | 'topTraveller' | 'groupCountries' | 'gap';
	metric: MetricRef | null;
	/** A number, or for bestMonth the month numbers (more than one on a tie) */
	answer: number;
	months?: number[];
}

export interface Place {
	rank: number;
	count: number;
	people: (Player & { goal: number | null })[];
}

/** Everyone with the highest score, or null if nobody reaches the minimum. */
function best(scores: Map<number, number>, people: Map<number, Player>, minimum: number) {
	const known = [...scores].filter(([id]) => people.has(id));
	const value = Math.max(0, ...known.map(([, score]) => score));
	if (value < minimum) return null;
	return { value, winners: known.filter(([, score]) => score === value).map(([id]) => people.get(id)!) };
}

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	if (!season) return { season: null, running: false, awards: [], questions: [], places: [] };

	const people = new Map(getActivePeople().map((p) => [p.id, { name: p.name, emoji: p.emoji }]));
	const metrics = getActiveMetrics();
	const sporting = metrics.find((m) => isSporting(m.name));
	const ref = (m: (typeof metrics)[number]): MetricRef => ({ name: m.name, nameNl: m.name_nl, emoji: m.emoji });
	const stats = getSeasonStatsInRange(season.id, `${season.year}-01-01`, `${season.year}-12-31`);
	const countries = getCountriesStats(season.id);

	const awards: Award[] = [];
	const addAward = (kind: Award['kind'], metric: MetricRef | null, scores: Map<number, number>, minimum: number) => {
		const top = best(scores, people, minimum);
		if (top) awards.push({ kind, metric, ...top });
	};

	// Small prizes first. The sporting champion is left out: that is the final ranking.
	const monthly = getMonthlyStats(season.id).filter((s) => s.metric_id === sporting?.id && people.has(s.person_id));
	if (sporting) {
		const january = new Map<number, number>();
		const improvement = new Map<number, number>();
		for (const { person_id, month, count } of monthly) {
			const monthNumber = Number(month.slice(5));
			if (monthNumber === 1) january.set(person_id, count);
			improvement.set(person_id, (improvement.get(person_id) ?? 0) + (monthNumber > 6 ? count : -count));
		}
		addAward('january', ref(sporting), january, 4);
		addAward('lateBloomer', ref(sporting), improvement, 6);
	}

	const longestDaily = new Map<number, number>();
	for (const metric of metrics) {
		const streaks = getStreaks(season.id, metric.id);
		const daily = new Map(streaks.map((s) => [s.person_id, s.longest_daily_streak]));
		longestDaily.set(metric.id, best(daily, people, 1)?.value ?? 0);
		addAward('dailyStreak', ref(metric), daily, 2);
		addAward('weeklyStreak', ref(metric), new Map(streaks.map((s) => [s.person_id, s.longest_weekly_streak])), 3);
	}

	const travelled = new Map(countries.map((c) => [c.person_id, c.country_count]));
	addAward('countries', null, travelled, 1);

	const countsFor = (metricId: number) =>
		new Map(stats.filter((s) => s.metric_id === metricId).map((s) => [s.person_id, s.count]));
	for (const metric of metrics) {
		if (metric.id !== sporting?.id) addAward('champion', ref(metric), countsFor(metric.id), 1);
	}

	// Final ranking: sporting decides, just like in the history. Last place first.
	const places: Place[] = [];
	if (sporting) {
		const goals = new Map(
			getGoalsForSeason(season.id).filter((g) => g.metric_id === sporting.id).map((g) => [g.person_id, g.target])
		);
		const counts = [...countsFor(sporting.id)];
		if (counts.some(([, count]) => count > 0)) {
			for (const count of [...new Set(counts.map(([, c]) => c))].sort((a, b) => a - b)) {
				places.push({
					rank: counts.filter(([, c]) => c > count).length + 1,
					count,
					people: counts
						.filter(([id, c]) => c === count && people.has(id))
						.map(([id]) => ({ ...people.get(id)!, goal: goals.get(id) ?? null }))
				});
			}
		}
	}

	// Questions never mention a name: the quiz comes before the prizes and must not give them away
	const questions: Question[] = [];
	const perMonth = new Map<number, number>();
	for (const { month, count } of monthly) {
		const monthNumber = Number(month.slice(5));
		perMonth.set(monthNumber, (perMonth.get(monthNumber) ?? 0) + count);
	}
	if (sporting && perMonth.size > 1) {
		const top = Math.max(...perMonth.values());
		const months = [...perMonth].filter(([, count]) => count === top).map(([month]) => month);
		questions.push({ kind: 'bestMonth', metric: ref(sporting), answer: top, months });
	}
	for (const metric of metrics) {
		const total = [...countsFor(metric.id).values()].reduce((sum, count) => sum + count, 0);
		if (total > 0) questions.push({ kind: 'total', metric: ref(metric), answer: total });
		const streak = longestDaily.get(metric.id) ?? 0;
		if (streak > 2) questions.push({ kind: 'dailyStreak', metric: ref(metric), answer: streak });
	}
	const mostCountries = best(travelled, people, 1);
	if (mostCountries) {
		questions.push({ kind: 'topTraveller', metric: null, answer: mostCountries.value });
		const visited = new Set(countries.filter((c) => people.has(c.person_id)).flatMap((c) => c.countries));
		questions.push({ kind: 'groupCountries', metric: null, answer: visited.size });
	}
	const top = places.at(-1);
	const second = places.at(-2);
	if (sporting && top && second && top.people.length === 1) {
		questions.push({ kind: 'gap', metric: ref(sporting), answer: top.count - second.count });
	}

	return {
		season: { year: season.year },
		running: localDateString() < `${season.year}-12-31`,
		awards,
		questions,
		places
	};
};
