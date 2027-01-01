import { describe, expect, it } from 'vitest';
import { forecastTotal, goalChance, paceForSure } from './forecast';

const at = (count: number, dayOfYear: number, usual = 100 / 365) => ({ count, dayOfYear, year: 2027, usual });

describe('forecast', () => {
	it('does not run away with a fast start', () => {
		const { expected, low, high } = forecastTotal(at(10, 14));
		expect(expected).toBeGreaterThan(100);
		expect(expected).toBeLessThan(200); // the pace alone would say 261
		expect(low).toBeLessThan(expected);
		expect(high).toBeGreaterThan(expected);
	});
	it('gets surer during the year', () => {
		const width = (day: number) => {
			const { low, high } = forecastTotal(at(Math.round((day * 100) / 365), day));
			return high - low;
		};
		expect(width(300)).toBeLessThan(width(60) / 2);
	});
	it('starts at last year and widens towards December', () => {
		expect(forecastTotal(at(0, 1)).expected).toBe(98);
		const soon = forecastTotal(at(50, 182), 200);
		const later = forecastTotal(at(50, 182));
		expect(soon.high - soon.low).toBeLessThan(later.high - later.low);
		expect(soon.expected).toBeLessThan(later.expected);
	});
	it('gives an even chance at the expected total, and a sure one once reached', () => {
		expect(goalChance(at(50, 182), forecastTotal(at(50, 182)).expected)).toBeCloseTo(0.5, 1);
		expect(goalChance(at(50, 182), 50)).toBe(1);
		expect(goalChance(at(50, 364), 90)).toBeLessThan(0.001);
	});
	it('knows somebody who has not started and has no last year', () => {
		expect(forecastTotal(at(0, 30, 0))).toEqual({ expected: 0, low: 0, high: 0 });
		expect(goalChance(at(0, 30, 0), 10)).toBe(0);
	});
	it('asks for more than just enough to be 90% sure, also for the highest goal', () => {
		expect(paceForSure(at(50, 182), 100)).toBeGreaterThan((50 / 183.5) * 7);
		expect(paceForSure(at(50, 182), 100)).toBeLessThan((65 / 183.5) * 7);
		expect(forecastTotal(at(2000, 14)).high).toBeGreaterThan(2000); // and it ends
		expect(paceForSure(at(0, 14), 999)).toBeCloseTo((1040 / 351.5) * 7, 0);
	});
});
