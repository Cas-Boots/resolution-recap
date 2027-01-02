import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';

const sendNotification = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => {}));
vi.mock('web-push', () => ({ generateVAPIDKeys: () => ({ publicKey: 'a', privateKey: 'b' }), sendNotification }));

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
vi.useFakeTimers({ now: new Date('2027-03-10T12:00:00Z'), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
const db = await import('./db');
const { logEntry } = await import('./logEntry');

const workout = { personId: 1, metricId: 1, entryDate: '2027-03-10', tags: 'gym', photo: Buffer.from([0xff, 0xd8, 0xff, 1]) };
const me = { personId: 1, isManager: false };
const phone = (endpoint: string, personId: number, locale = 'nl') => db.savePushSubscription({ endpoint, p256dh: 'x', auth: 'y', locale }, personId);
const sent = () => sendNotification.mock.calls.map(([sub, text]) => [(sub as { endpoint: string }).endpoint, JSON.parse(text as string).title]);
const log = (entryDate = workout.entryDate) => {
	const result = logEntry({ ...workout, entryDate }, me);
	if ('error' in result) throw new Error(result.error);
	return result.entry.id;
};

db.setGoal(db.getActiveSeason()!.id, 1, 1, 100);
phone('mine', 1);
phone('second', 2);
phone('third', 3, 'en');
phone('quiet', 4);
db.setPushChoices('quiet', { photos: false, reminders: true });
const name = db.getAllPeople().find((p) => p.id === 1)!.name;

beforeEach(() => sendNotification.mockClear());

it('tells everybody else who wants to know that somebody worked out', async () => {
	log();
	await vi.advanceTimersByTimeAsync(29_000);
	expect(sent()).toEqual([]);
	await vi.advanceTimersByTimeAsync(2_000);
	expect(sent().sort()).toEqual([['second', `${name} heeft gesport!`], ['third', `${name} worked out!`]]);
});

it('stays quiet about an undone entry and about last week', async () => {
	db.softDeleteEntries([log()], 1);
	log('2027-03-03');
	await vi.advanceTimersByTimeAsync(31_000);
	expect(sent()).toEqual([]);
});

it('knows who gets notified', () => {
	expect(db.getPersonIdsWithPush().sort()).toEqual([1, 2, 3]);
});
