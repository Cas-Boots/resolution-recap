import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import * as v from 'valibot';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
vi.useFakeTimers({ now: new Date('2027-03-10T12:00:00Z'), toFake: ['Date'] });
const db = await import('./db');
const { logEntry } = await import('./logEntry');
const { endpoint } = await import('./endpoint');

const photo = Buffer.from([0xff, 0xd8, 0xff, 1]);
const me = { personId: 1, isManager: false };
const manager = { personId: 2, isManager: true };
const workout = { personId: 1, metricId: 1, entryDate: '2027-03-09', tags: 'gym', photo };
const errorOf = (...args: Parameters<typeof logEntry>) => {
	const result = logEntry(...args);
	return 'error' in result ? result.error : null;
};

it('asks for a goal, a photo and one sport', () => {
	expect(errorOf(workout, me)).toBe('Set your sporting goal first');
	db.setGoal(db.getActiveSeason()!.id, 1, 1, 100);
	expect(errorOf({ ...workout, photo: undefined }, me)).toBe('A photo is required');
	expect(errorOf({ ...workout, tags: 'gym,padel' }, me)).toBe('Sporting entries require exactly one activity type.');
	expect(errorOf(workout, me)).toBeNull();
});

it('is only for yourself and for this season, except for a manager', () => {
	expect(errorOf({ ...workout, personId: 2 }, me)).toBe('You can only log for yourself');
	expect(errorOf({ ...workout, entryDate: '2027-03-11' }, me)).toBe('Date must be within the current season and not in the future');
	expect(errorOf({ ...workout, entryDate: '2031-01-01' }, manager)).toBe('There is no season for this date');
	expect(errorOf(workout, manager)).toBeNull();
});

it('stores what the phone sends twice only once', () => {
	const first = logEntry({ ...workout, clientId: 'twice' }, me);
	const second = logEntry({ ...workout, clientId: 'twice' }, me);
	expect([first, second].map((r) => 'entry' in r && [r.entry.id, r.isNew])).toEqual([
		['entry' in first && first.entry.id, true],
		['entry' in first && first.entry.id, false]
	]);
});

it('checks what is sent before the handler gets it', async () => {
	const POST = endpoint({ allow: ['manager'], body: v.object({ n: v.number() }) }, ({ body }) => ({ twice: body.n * 2 }));
	const call = (body: string) => POST({ locals: manager, url: new URL('http://x/'), request: new Request('http://x/', { method: 'POST', body }) } as unknown as Parameters<typeof POST>[0]);
	expect(await (await call('{"n":2}')).json()).toEqual({ twice: 4 });
	expect((await call('{"n":"2"}')).status).toBe(400);
	expect((await call('not json')).status).toBe(400);
});

it('lets you bring back what you deleted, but not what a manager took away', async () => {
	const { DELETE } = await import('../../routes/api/entries/+server');
	const result = logEntry(workout, me);
	const id = 'entry' in result ? result.entry.id : 0;
	const call = async (locals: object, action?: 'undelete') => {
		const request = new Request('http://x/', { method: 'DELETE', body: JSON.stringify({ id, action }) });
		return (await DELETE({ locals, url: new URL('http://x/'), request, params: {} } as unknown as Parameters<typeof DELETE>[0])).status;
	};
	expect(await call(me, 'undelete')).toBe(403); // nothing to bring back
	expect(await call(me)).toBe(200);
	expect(await call({ personId: 3, isManager: false }, 'undelete')).toBe(403);
	expect(await call(me, 'undelete')).toBe(200);
	expect(db.getEntry(id)?.deleted_at).toBeNull();
	expect(await call(manager)).toBe(200);
	expect(await call(me, 'undelete')).toBe(403);
});

it('tells what an entry earned, and takes it back with the entry', async () => {
	const { earnedKeys } = await import('./achievements');
	const season = db.getActiveSeason()!;
	db.setGoal(season.id, 4, 1, 100);
	const mine = { ...workout, personId: 4, entryDate: '2027-02-02' };
	const first = logEntry(mine, { personId: 4, isManager: false });
	expect('entry' in first && first.newAchievements).toEqual(['first']);
	const second = logEntry(mine, { personId: 4, isManager: false });
	expect('entry' in second && second.newAchievements).toEqual([]);
	for (const result of [first, second]) if ('entry' in result) db.softDeleteEntries([result.entry.id], 4);
	expect(earnedKeys(season, 4)).toEqual([]);
});
