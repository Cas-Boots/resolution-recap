import { daysInYear } from '#lib/seasonRules.ts';

/** Before this day of the year, comparing the pace with last year says nothing. The forecast does work: it starts from last year. */
export const PACE_FROM = 14;

/**
 * How many days of this year the pace of last year is worth. Chosen on the season of 2026, starting
 * from the totals of 2025. Giving recent weeks more weight, the day of the week and the time of year
 * made the forecast worse there, so they are left out.
 */
const PRIOR_DAYS = 21;

export interface Progress {
	count: number;
	dayOfYear: number;
	year: number;
	/** Workouts a day to expect from this person, from last year */
	usual: number;
}

/** The pace is a gamma distribution: last year's, updated with every day of this year */
function learn({ count, dayOfYear, year, usual }: Progress, until = daysInYear(year)) {
	// Today is half over
	return { shape: usual * PRIOR_DAYS + count, rate: PRIOR_DAYS + dayOfYear - 0.5, left: until - dayOfYear + 0.5 };
}

/** Chance of 0, 1, 2, … more workouts up to and including day `until`: a negative binomial distribution */
function* chances(progress: Progress, until?: number): Generator<number> {
	const { shape, rate, left } = learn(progress, until);
	const again = left / (rate + left);
	// As a logarithm, because the first ones can be too small for a number
	let log = shape * Math.log(1 - again);
	for (let more = 0; ; more++) {
		yield Math.exp(log);
		log += Math.log(((more + shape) / (more + 1)) * again);
	}
}

/** Total on day `until`, normally 31 December, with the range it ends up in four times out of five */
export function forecastTotal(progress: Progress, until?: number): { expected: number; low: number; high: number } {
	const { shape, rate, left } = learn(progress, until);
	const range = { expected: Math.round(progress.count + (shape / rate) * left), low: -1, high: -1 };
	let sum = 0;
	let total = progress.count;
	for (const chance of chances(progress, until)) {
		sum += chance;
		if (range.low < 0 && sum >= 0.1) range.low = total;
		if (sum >= 0.9) break;
		total++;
	}
	return { ...range, high: total };
}

/** Chance (0 to 1) to reach the goal */
export function goalChance(progress: Progress, goal: number): number {
	let short = 0;
	let needed = goal - progress.count;
	if (needed <= 0) return 1;
	for (const chance of chances(progress)) {
		short += chance;
		if (--needed === 0) break;
	}
	return Math.max(0, 1 - short);
}

/** Times a week that, when kept up, gives a chance of 90% */
export function paceForSure({ count, dayOfYear, year }: Progress, goal: number): number {
	const left = learn({ count, dayOfYear, year, usual: 0 }).left;
	const needed = goal - count;
	if (needed <= 0) return 0;
	// The Poisson mean that stays below `needed` in one case out of ten (Wilson-Hilferty)
	const mean = needed * (1 - 1 / (9 * needed) + 1.2816 / (3 * Math.sqrt(needed))) ** 3;
	return (mean / left) * 7;
}
