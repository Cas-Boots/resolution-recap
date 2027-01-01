import { describe, expect, it } from 'vitest';
import { cumulative, highlights, perDay, raceAt, topSports, type Log } from './yearStory';

const log = (person: number, day: number, sport = 'gym', cake = false): Log => ({ person, day, month: 0, sport, cake });
const logs = [log(0, 0), log(0, 1), log(1, 1), log(1, 1), log(1, 2), log(0, 2, '', true)];

describe('year story', () => {
	it('adds up per day and leaves out cake', () => {
		expect(cumulative(logs, 2, 3)).toEqual([[0, 0], [1, 0], [2, 2], [2, 3]]);
		expect(perDay(logs, 3)).toEqual([1, 3, 1]);
	});
	it('ends the race with the exact totals and the right order', () => {
		const end = raceAt(cumulative(logs, 2, 3), 3);
		expect(end.map((r) => [r.count, r.value, r.place])).toEqual([[2, 2, 1], [3, 3, 0]]);
		expect(raceAt(cumulative(logs, 2, 3), 0.5)[0].value).toBe(0.5);
	});
	it('adds up the sports that do not fit', () => {
		const many = ['a', 'a', 'a', 'b', 'b', 'c', 'd'].map((s) => log(0, 0, s));
		expect(topSports(many, 3)).toEqual([{ sport: 'a', count: 3 }, { sport: 'b', count: 2 }, { sport: null, count: 2 }]);
		expect(topSports(many, 4).at(-1)).toEqual({ sport: 'd', count: 1 });
	});
	it('picks the most loved photo of each week', () => {
		const photos = [{ day: 0, love: 1 }, { day: 3, love: 4 }, { day: 8, love: 0 }];
		expect(highlights(photos, 7)).toEqual([photos[1], photos[2]]);
	});
});
