import { describe, expect, it } from 'vitest';
import { favouriteSports } from './sports';

const times = (tag: string, n: number, date: string) => Array.from({ length: n }, () => ({ tag, date }));

describe('favouriteSports', () => {
	it('puts what somebody does now before what they did a lot last year', () => {
		expect(favouriteSports([...times('running', 40, '2026-03-01'), ...times('padel', 4, '2026-12-28')], '2027-01-05').slice(0, 2)).toEqual(['padel', 'running']);
	});
	it('shows only their own sports once we know somebody', () => {
		const logs = [...times('running', 9, '2026-12-01'), ...times('padel', 2, '2026-12-01')];
		expect(favouriteSports(logs, '2027-01-05', ['gym', 'yoga'])).toEqual(['running', 'padel']);
	});
	it('fills up with the sports of the group, then with common ones, for who has hardly logged', () => {
		expect(favouriteSports(times('yoga', 1, '2027-01-02'), '2027-01-05', ['padel', 'yoga'])).toEqual(['yoga', 'padel', 'gym', 'running', 'cycling']);
		expect(favouriteSports([], '2027-01-05')).toHaveLength(5);
	});
	it('offers at most eight, and never "other" or an unknown sport', () => {
		const sports = ['gym', 'padel', 'yoga', 'tennis', 'running', 'cycling', 'boxing', 'golf', 'dance', 'other', 'nonsense'];
		const tiles = favouriteSports(sports.flatMap((tag) => times(tag, 2, '2027-01-02')), '2027-01-05');
		expect(tiles).toHaveLength(8);
		expect(tiles).not.toContain('other');
		expect(tiles).not.toContain('nonsense');
	});
});
