import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const db = await import('./db');
const photos = await import('./photos');
const sets = await import('./photoSets');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 1]);
const as = (personId: number) => ({ role: 'participant', personId, locale: 'nl' }) as App.Locals;
const season = db.getActiveSeason()!;

it('lets others add photos, but only remove their own', () => {
	const id = sets.createPhotoSet(season.id, 1, 'Oud en nieuw', '', '2026-12-31');
	sets.addSetPhoto(id, 1, photos.savePhoto(jpeg), 'a');
	sets.addSetPhoto(id, 2, photos.savePhoto(jpeg), 'b');
	expect(() => sets.addSetPhoto(id, 2, photos.savePhoto(jpeg), 'b')).toThrow();
	const removable = (person: number) => sets.getPhotoSets(season.id, as(person))[0].photos.map((p) => p.removable);
	expect([removable(1), removable(2), removable(3)]).toEqual([[true, true], [false, true], [false, false]]);
	expect(db.getPhotosInUse()).toHaveLength(2);
});

it('survives an export and import, and an import of an older backup', () => {
	const data = JSON.parse(JSON.stringify(db.exportAllData()));
	expect(db.importAllData(data, 'replace').errors).toEqual([]);
	expect(sets.getPhotoSets(season.id, as(1))[0].photos).toHaveLength(2);
	delete data.photo_sets;
	delete data.set_photos;
	db.importAllData(data, 'replace');
	expect(sets.getPhotoSets(season.id, as(1))).toHaveLength(1);
});

it('deletes the files together with the set', () => {
	const [set] = sets.getPhotoSets(season.id, as(1));
	const names = sets.getSetPhotoNames(set.id);
	sets.deletePhotoSet(set.id);
	expect(names.map(photos.hasPhoto)).toEqual([false, false]);
	expect(sets.getPhotoSets(season.id, as(1))).toEqual([]);
});
