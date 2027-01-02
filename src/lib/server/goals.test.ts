import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Endpoint } from './endpoint';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const db = await import('./db');
const { POST } = await import('../../routes/api/goals/+server');

const SPORT = 1;
const now = db.getActiveSeason()!;
const earlier = db.createSeason(now.year - 1, 'Earlier');
const next = db.createSeason(now.year + 1, 'Next');

async function setGoal(who: { personId: number; isManager?: boolean; viewSeasonId?: number }, target: number, seasonId?: number): Promise<number> {
	const locals = { isManager: false, usesReserveKey: false, sessions: [], locale: 'nl', ...who };
	const request = new Request('http://x/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ personId: 1, metricId: SPORT, target, seasonId }) });
	return (await POST({ locals, request, url: new URL('http://x/'), params: {} } as unknown as Parameters<Endpoint>[0])).status;
}
const goalOf = (seasonId: number) => db.getGoal(seasonId, 1, SPORT)?.target;

beforeEach(() => void vi.useFakeTimers({ now: new Date(now.year, 0, 3, 12), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('setting a goal', () => {
	it('is possible for yourself in the active season', async () => {
		expect(await setGoal({ personId: 1 }, 100, now.id)).toBe(201);
		expect(goalOf(now.id)).toBe(100);
	});

	it('never changes another season', async () => {
		db.setGoal(earlier.id, 1, SPORT, 150);
		expect(await setGoal({ personId: 1 }, 10, earlier.id)).toBe(403);
		expect(await setGoal({ personId: 1, viewSeasonId: earlier.id }, 10)).toBe(403);
		expect(await setGoal({ personId: 1 }, 10, next.id)).toBe(403);
		expect(goalOf(earlier.id)).toBe(150);
		expect(goalOf(next.id)).toBeUndefined();
	});

	it('of an earlier season can still be corrected by a manager', async () => {
		expect(await setGoal({ personId: 2, isManager: true }, 120, earlier.id)).toBe(201);
		expect(goalOf(earlier.id)).toBe(120);
	});
});
