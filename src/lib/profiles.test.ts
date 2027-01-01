import { describe, expect, it } from 'vitest';
import { mostAlike, profiles } from './profiles';
import type { Log } from './yearStory';

const log = (person: number, day: number, sport = 'gym', cake = false): Log => ({ person, day, month: new Date(2027, 0, day + 1).getMonth(), sport, cake });
// 1 January 2027 is a Friday, so day 1 is a Saturday and day 3 a Monday
const weekly = (person: number, first: number, sport = 'gym') => Array.from({ length: 50 }, (_, i) => log(person, first + i * 7, sport));

describe('profiles', () => {
	it('gives everybody another title that fits', () => {
		const found = profiles([...weekly(0, 1), ...weekly(1, 3), ...weekly(2, 4), ...['padel', 'running', 'yoga', 'golf'].map((s, i) => log(2, 10 + i, s))], 3, 2027, 365);
		expect(found.find((p) => p.person === 0)?.trait).toBe('weekend');
		expect(new Set(found.map((p) => p.trait)).size).toBe(found.length);
		expect(found.find((p) => p.trait === 'variety')?.person ?? 2).toBe(2);
	});
	it('leaves nobody out, also when there are more people than titles', () => {
		const many = Array.from({ length: 14 }, (_, i) => weekly(i, i % 7)).flat();
		const found = profiles(many, 14, 2027, 365);
		expect(found.map((p) => p.person)).toEqual(Array.from({ length: 14 }, (_, i) => i));
		const titles = found.map((p) => p.trait).filter((t) => t !== 'allround');
		expect(new Set(titles).size).toBe(titles.length);
	});
	it('never claims more than the others when that is not so', () => {
		const found = profiles([...weekly(0, 1), ...weekly(1, 3), ...weekly(2, 3, 'padel')], 3, 2027, 365);
		for (const p of found) if (p.trait !== 'allround') expect(p.value).toBeGreaterThan(p.others);
	});
	it('leaves out who hardly did anything, and says nothing about one person', () => {
		expect(profiles([...weekly(0, 1), log(1, 3)], 2, 2027, 365)).toEqual([]);
	});
	it('finds who are most alike', () => {
		expect(mostAlike([...weekly(0, 1), ...weekly(1, 3, 'padel'), ...weekly(2, 3, 'padel')], 3, 2027, 365)).toEqual({ pair: [1, 2], sport: 'padel' });
		expect(mostAlike([...weekly(0, 1), ...weekly(1, 3)], 2, 2027, 365)).toBeNull();
	});
});
