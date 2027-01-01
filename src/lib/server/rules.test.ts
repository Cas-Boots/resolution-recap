import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const sendNotification = vi.hoisted(() => vi.fn(async (_subscription: unknown, _payload: string) => {}));
vi.mock('web-push', () => ({ sendNotification, generateVAPIDKeys: () => ({ publicKey: 'a', privateKey: 'b' }) }));

const db = await import('./db');
const { reminderFor, sendReminders } = await import('./reminders');
const { getStandings } = await import('./standings');

const SPORT = 1;
const at = (month: number, day: number, hour = 19) => new Date(2027, month - 1, day, hour);
const season = () => db.getActiveSeason()!;
const log = (person: number, date: string, clientId?: string) => db.createEntry({ seasonId: season().id, personId: person, metricId: SPORT, entryDate: date, tags: 'gym', photos: ['x.jpg'], byPersonId: person, clientId });
const total = (person: number) => getStandings(season(), undefined, at(6, 1)).find((p) => p.personId === person)!.sport;

beforeAll(() => {
	for (const person of db.getActivePeople()) db.setGoal(season().id, person.id, SPORT, 100);
});

describe('what counts', () => {
	it('stops counting at three votes and counts again when one is taken back', () => {
		const entry = log(1, '2027-01-02');
		expect([2, 3].map((p) => db.voteAgainst(entry.id, p, true))).toEqual([true, true]);
		expect(total(1)).toBe(1);
		expect(db.voteAgainst(entry.id, 4, true)).toBe(false);
		expect(total(1)).toBe(0);
		expect(db.voteAgainst(entry.id, 4, false)).toBe(true);
		expect(total(1)).toBe(1);
	});
	it('lets the tracker overrule the group', () => {
		const entry = log(2, '2027-01-02');
		for (const p of [1, 3, 4]) db.voteAgainst(entry.id, p, true);
		db.setOverruled(entry.id, true);
		expect(total(2)).toBe(1);
		db.setOverruled(entry.id, false);
		expect(total(2)).toBe(0);
	});
	it('forgets the votes when the sport is changed', () => {
		const entry = log(3, '2027-01-02');
		for (const p of [1, 2, 4]) db.voteAgainst(entry.id, p, true);
		db.updateEntry(entry.id, 3, SPORT, '2027-01-02', undefined, 'padel');
		expect(total(3)).toBe(1);
	});
	it('refuses the same entry from a phone twice', () => {
		const id = crypto.randomUUID();
		const entry = log(4, '2027-01-02', id);
		expect(db.getEntryByClientId(id, 4)?.id).toBe(entry.id);
		expect(() => log(4, '2027-01-02', id)).toThrow();
	});
});

describe('sports', () => {
	it('knows golf by both names, without adding it as a new sport', () => {
		expect(['golf', 'Golf', 'golfen'].map(db.resolveSportTag)).toEqual(['golf', 'golf', 'golf']);
		expect(db.getCustomSports()).toEqual([]);
	});
});

describe('reminderFor', () => {
	const person = { goal: 100, lastEntry: '2027-03-01' };
	it('only speaks early in the evening', () => {
		expect(reminderFor(person, 2027, at(3, 9, 17), true)).toBeNull();
		expect(reminderFor(person, 2027, at(3, 9, 18), true)?.kind).toBe('quiet');
		expect(reminderFor(person, 2027, at(3, 9, 21), true)).toBeNull();
	});
	it('waits a whole week and keeps the same key as long as nothing is logged', () => {
		expect(reminderFor(person, 2027, at(3, 6), true)).toBeNull();
		expect(reminderFor(person, 2027, at(3, 8), true)?.key).toBe(reminderFor(person, 2027, at(3, 20), true)?.key);
	});
	it('asks for a goal two days before the deadline and on the day', () => {
		const none = { goal: null, lastEntry: null };
		expect([4, 5, 6, 7, 8].map((day) => !!reminderFor(none, 2027, at(1, day), true))).toEqual([false, true, false, true, false]);
	});
	it('gives the standings on Sunday, unless nobody did anything', () => {
		expect(reminderFor(person, 2027, at(3, 7), true)?.kind).toBe('week');
		expect(reminderFor(person, 2027, at(3, 7), false)).toBeNull();
	});
	it('is silent after the season', () => {
		expect(reminderFor(person, 2027, new Date(2028, 0, 9, 19), true)).toBeNull();
	});
});

describe('sendReminders', () => {
	it('sends each one once, and only to phones that want them', async () => {
		const sub = { p256dh: 'k', auth: 'k', locale: 'nl' };
		db.savePushSubscription({ ...sub, endpoint: 'one' }, 1);
		db.savePushSubscription({ ...sub, endpoint: 'two' }, 2);
		db.setPushChoices('two', { photos: true, reminders: false });
		await sendReminders(at(1, 3)); // a Sunday
		await sendReminders(at(1, 3, 20));
		expect(sendNotification).toHaveBeenCalledTimes(1);
		const message = JSON.parse(sendNotification.mock.calls[0][1]);
		expect(message).toMatchObject({ url: '/stand', title: 'Samen 3 keer gesport deze week' });
	});
	it('keeps the choices when a phone registers again', () => {
		db.savePushSubscription({ endpoint: 'two', p256dh: 'n', auth: 'n', locale: 'en' }, 2);
		expect(db.getPushChoices('two')).toEqual({ photos: true, reminders: false });
	});
});
