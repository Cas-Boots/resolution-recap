import { MAX_SET_PHOTOS } from '$lib/feed';
import { db } from './db';
import { removePhoto } from './photos';

interface SetRow {
	id: number;
	season_id: number;
	person_id: number | null;
	title: string;
	text: string | null;
	taken_on: string;
}
interface PhotoRow {
	id: number;
	set_id: number;
	person_id: number | null;
	photo: string;
}

export const getPhotoSet = (id: number) => db.prepare('SELECT * FROM photo_sets WHERE id = ?').get(id) as SetRow | undefined;

/** The tracker may change every set, the others the ones they started. */
export const mayEditSet = (set: SetRow, locals: App.Locals) => locals.role === 'tracker' || (locals.personId !== undefined && set.person_id === locals.personId);

/** What the album may know about the sets of a season, newest moment first */
export function getPhotoSets(seasonId: number, locals: App.Locals) {
	const sets = db.prepare('SELECT * FROM photo_sets WHERE season_id = ? ORDER BY taken_on DESC, id DESC').all(seasonId) as SetRow[];
	const people = new Map((db.prepare('SELECT id, name, emoji FROM people').all() as { id: number; name: string; emoji: string }[]).map((p) => [p.id, { name: p.name, emoji: p.emoji }]));
	const photos = db.prepare('SELECT * FROM set_photos WHERE set_id = ? ORDER BY id');
	return sets.map((set) => {
		const editable = mayEditSet(set, locals);
		return {
			id: set.id,
			title: set.title,
			text: set.text,
			takenOn: set.taken_on,
			person: people.get(set.person_id ?? 0) ?? null,
			editable,
			photos: (photos.all(set.id) as PhotoRow[]).map((p) => ({
				/** For the `v` in its URL */
				v: p.photo.slice(0, 8),
				person: people.get(p.person_id ?? 0) ?? null,
				removable: editable || (locals.personId !== undefined && p.person_id === locals.personId)
			}))
		};
	});
}

export type PhotoSet = ReturnType<typeof getPhotoSets>[number];

export const getSetPhotoNames = (setId: number) => db.prepare('SELECT photo FROM set_photos WHERE set_id = ? ORDER BY id').pluck().all(setId) as string[];

export function createPhotoSet(seasonId: number, personId: number | null, title: string, text: string, takenOn: string): number {
	return Number(db.prepare('INSERT INTO photo_sets (season_id, person_id, title, text, taken_on) VALUES (?, ?, ?, ?, ?)').run(seasonId, personId, title, text || null, takenOn).lastInsertRowid);
}

export function updatePhotoSet(id: number, title: string, text: string, takenOn: string): void {
	db.prepare('UPDATE photo_sets SET title = ?, text = ?, taken_on = ? WHERE id = ?').run(title, text || null, takenOn, id);
}

export function deletePhotoSet(id: number): void {
	const names = getSetPhotoNames(id);
	db.transaction(() => {
		db.prepare('DELETE FROM set_photos WHERE set_id = ?').run(id);
		db.prepare('DELETE FROM photo_sets WHERE id = ?').run(id);
	})();
	names.forEach(removePhoto);
}

export const isSetFull = (setId: number) => getSetPhotoNames(setId).length >= MAX_SET_PHOTOS;

export const hasSetPhoto = (clientId: string) => !!db.prepare('SELECT 1 FROM set_photos WHERE client_id = ?').get(clientId);

export function addSetPhoto(setId: number, personId: number | null, photo: string, clientId: string): void {
	db.prepare('INSERT INTO set_photos (set_id, person_id, photo, client_id) VALUES (?, ?, ?, ?)').run(setId, personId, photo, clientId);
}

/** `version`: the start of the file name */
export function findSetPhoto(setId: number, version: string): PhotoRow | undefined {
	if (!/^[0-9a-f]{8}$/.test(version)) return undefined;
	return db.prepare(`SELECT * FROM set_photos WHERE set_id = ? AND photo LIKE ? || '%'`).get(setId, version) as PhotoRow | undefined;
}

export function deleteSetPhoto(photo: PhotoRow): void {
	db.prepare('DELETE FROM set_photos WHERE id = ?').run(photo.id);
	removePhoto(photo.photo);
}
