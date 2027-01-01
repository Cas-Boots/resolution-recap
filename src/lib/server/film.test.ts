import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const db = await import('./db');
const { filmSeason, getFilm } = await import('./film');

const participant = { personId: 1, isManager: false } as App.Locals;
const manager = { personId: 2, isManager: true } as App.Locals;

it('keeps the film a surprise for the group until the year is over', () => {
	db.db.exec(`INSERT INTO seasons (year, name) VALUES (2026, 'Season 2026')`);
	const season2026 = db.getSeasonByYear(2026)!.id;
	const newYearsEve = new Date(2027, 11, 31, 23);
	expect(filmSeason(participant, newYearsEve)?.year).toBe(2026);
	expect(filmSeason({ ...participant, viewSeasonId: db.getSeasonByYear(2027)!.id }, newYearsEve)?.year).toBe(2026);
	expect(filmSeason({ ...participant, viewSeasonId: season2026 }, new Date(2028, 0, 1))?.year).toBe(2026);
	expect(filmSeason(participant, new Date(2028, 0, 1))?.year).toBe(2027);
	expect(filmSeason(manager, new Date(2027, 5, 1))?.year).toBe(2027);
	expect(filmSeason({ ...manager, viewSeasonId: season2026 }, new Date(2028, 0, 1))?.year).toBe(2026);
});

it('only shows what counts', () => {
	const season = db.getActiveSeason()!;
	db.createEntry({ seasonId: season.id, personId: 1, metricId: 1, entryDate: '2027-12-31', tags: 'gym', photos: ['a.jpg'] });
	const wrong = db.createEntry({ seasonId: season.id, personId: 2, metricId: 1, entryDate: '2027-01-01', tags: 'gym', photos: ['b.jpg'] });
	for (const p of [1, 3, 4]) db.voteAgainst(wrong.id, p, true);
	const film = getFilm(season, manager, new Date(2028, 0, 1));
	expect(film.logs.map((l) => [l.day, l.month])).toEqual([[364, 11]]);
	expect(film.photos.map((p) => p.day)).toEqual([364]);
	expect([film.days, film.running]).toEqual([365, false]);
});
