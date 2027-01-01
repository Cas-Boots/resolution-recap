import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const db = await import('./db');

it('lets everybody look back, but only managers ahead', () => {
	const [past, next] = [db.createSeason(2026, 'Season 2026'), db.createSeason(2028, 'Season 2028')];
	const during = new Date(2027, 11, 31);
	const may = (isManager: boolean) => [past, db.getActiveSeason()!, next].map((s) => db.maySeeSeason(s, isManager, during));
	expect(may(false)).toEqual([true, true, false]);
	expect(may(true)).toEqual([true, true, true]);
});
