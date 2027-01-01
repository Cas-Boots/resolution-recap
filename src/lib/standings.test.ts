import { describe, expect, it } from 'vitest';
import { aheadOfPlan, neededPerWeek, rankBy, type Standing } from './standings';

const row = (name: string, more: Partial<Standing> = {}): Standing => ({ name, emoji: '', own: false, goal: 100, sport: 0, week: 0, cake: 0, ...more });

describe('rankBy', () => {
	it('puts progress on your own goal above the highest count', () => {
		const ranked = rankBy([row('A', { goal: 200, sport: 50 }), row('B', { goal: 40, sport: 20 })], 'goal');
		expect(ranked.map((r) => [r.name, r.rank])).toEqual([['B', 1], ['A', 2]]);
	});
	it('shares places, skips the next one, and gives no place without a score', () => {
		const ranked = rankBy([row('A', { week: 2 }), row('B', { week: 3 }), row('C', { week: 3 }), row('D')], 'week');
		expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3, null]);
	});
	it('copes with somebody without a goal', () => {
		expect(rankBy([row('A', { goal: null, sport: 9 })], 'goal')[0].rank).toBeNull();
	});
});

describe('pace', () => {
	it('spreads what is left over the days that are left, today included', () => {
		expect(neededPerWeek(row('A', { goal: 365 }), 2027, new Date(2027, 0, 1))).toBe(7);
		expect(neededPerWeek(row('A', { goal: 101, sport: 100 }), 2027, new Date(2027, 11, 31))).toBe(7);
	});
	it('is null when the goal is reached or the year is over', () => {
		expect(neededPerWeek(row('A', { sport: 100 }), 2027, new Date(2027, 5, 1))).toBeNull();
		expect(neededPerWeek(row('A'), 2027, new Date(2028, 0, 1))).toBeNull();
	});
	it('counts whole sessions ahead of the plan', () => {
		expect(aheadOfPlan(row('A', { goal: 365, sport: 12 }), 2027, new Date(2027, 0, 10))).toBe(2);
	});
});
