import { expect, it } from 'vitest';
import { ACHIEVEMENTS, achievementsOf, closest, type Log } from './achievements';

let id = 0;
const log = (date: string, sport: string | null = 'gym', person = 1): Log => ({ id: ++id, person, date: `2027-${date}`, sport, cake: false });
const cake = (date: string): Log => ({ ...log(date, null), cake: true });
const days = (month: string, from: number, count: number, step = 1) => Array.from({ length: count }, (_, i) => log(`${month}-${String(from + i * step).padStart(2, '0')}`));
const of = (logs: Log[], today = '2027-12-31', goal: number | null = 20, lastYear: string[] | null = ['gym']) =>
	Object.fromEntries(achievementsOf([{ id: 1, goal, lastYear: lastYear && new Set(lastYear) }, { id: 2, goal: null, lastYear: null }], logs, today).get(1)!.map((e) => [e.key, e]));

it('has every key once, with a text in both languages', () => {
	expect(new Set(ACHIEVEMENTS.map((a) => a.key)).size).toBe(ACHIEVEMENTS.length);
	expect(ACHIEVEMENTS.filter((a) => [...a.nl, ...a.en].some((text) => !text || text.endsWith('.')))).toEqual([]);
});

it('gives it to the entry that did it, by date and not by when it was logged', () => {
	const late = log('03-01');
	const logs = [...days('03', 2, 9), late];
	expect(of(logs).times_10).toMatchObject({ date: '2027-03-10', entryId: logs[8].id, count: 10 });
	expect(of(logs).first.entryId).toBe(late.id);
	expect(of(logs.slice(1)).times_10.date).toBeNull();
});

it('counts towards the own goal, rounded up', () => {
	expect(of(days('03', 1, 4)).goal_25).toMatchObject({ target: 5, count: 4, date: null });
	expect(of(days('03', 1, 5)).goal_25.date).toBe('2027-03-05');
	expect(of(days('03', 1, 5), undefined, null).goal_25).toMatchObject({ target: null, date: null });
});

it('keeps a row alive until it is really broken, and keeps what was earned', () => {
	const two = days('03', 1, 2);
	expect(of(two, '2027-03-02').days_3.count).toBe(2);
	expect(of(two, '2027-03-03').days_3.count).toBe(2); // today can still be
	expect(of(two, '2027-03-04').days_3.count).toBe(0);
	expect(of(days('03', 1, 3), '2027-06-01').days_3).toMatchObject({ date: '2027-03-03', count: 0 });
});

it('starts weeks on Monday, also around New Year', () => {
	// 1 January 2027 is a Friday
	const weekly = [log('01-03'), log('01-04'), log('01-17'), log('01-18')];
	expect(of(weekly, '2027-01-18').weeks_4.date).toBe('2027-01-18');
	expect(of([log('01-02'), log('01-03'), log('01-04'), log('01-05')], '2027-01-05').week_4).toMatchObject({ count: 2, date: null });
	expect(of([...days('01', 4, 2), ...days('01', 11, 1)], '2027-01-12').twice_8.count).toBe(1);
});

it('knows what was new, together and earned with a workout', () => {
	expect(of([log('02-01')]).new_sport.date).toBeNull();
	expect(of([log('02-01', 'padel')]).new_sport.date).toBe('2027-02-01');
	expect(of([log('02-01', 'padel')], undefined, 20, null).new_sport.target).toBeNull();
	const other = log('02-01', 'padel', 2);
	expect(of([log('02-01', 'padel'), other])).toMatchObject({ same_day: { count: 1 }, everybody: { date: '2027-02-01' } });
	expect(of([log('02-01'), other])).toMatchObject({ same_day: { count: 0 }, everybody: { date: '2027-02-01' } });
	expect(of([cake('02-01'), log('02-01'), cake('02-01')]).cake_earned.count).toBe(1);
});

it('leaves cake out of everything about sport', () => {
	const only = of([cake('01-01'), cake('01-02'), cake('01-03')]);
	expect(Object.values(only).filter((e) => e.date).map((e) => e.key)).toEqual(['cake_1']);
});

it('calls it a comeback only after more than ten days', () => {
	expect(of([log('02-01'), log('02-11')]).comeback.date).toBeNull();
	expect(of([log('02-01'), log('02-12')]).comeback.date).toBe('2027-02-12');
});

it('suggests what is closest, one of each kind', () => {
	const next = closest(Object.values(of(days('03', 1, 9), '2027-03-09')));
	expect(next.map((e) => e.key)).toContain('times_10');
	expect(next.length).toBeLessThanOrEqual(3);
	expect(closest(Object.values(of([])))).toEqual([]);
});
