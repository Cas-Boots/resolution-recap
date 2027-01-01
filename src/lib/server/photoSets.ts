import { MAX_SET_PHOTOS } from '#lib/feed.ts';
import { groupBy } from '#lib/groupBy.ts';
import { db, type FeedReply } from './db';
import { removePhoto } from './photos';

interface SetRow {
	id: number;
	season_id: number;
	person_id: number | null;
	title: string;
	text: string | null;
	taken_on: string;
}
export interface SetPhoto {
	id: number;
	set_id: number;
	person_id: number | null;
	photo: string;
}

type Reaction = { person_id: number; name: string; emoji: string };

export const getPhotoSet = (id: number) => db.prepare('SELECT * FROM photo_sets WHERE id = ?').get(id) as SetRow | undefined;

/** Managers may change every set, the others the ones they started. */
export const mayEditSet = (set: SetRow, locals: App.Locals) => locals.isManager || (locals.personId !== undefined && set.person_id === locals.personId);

/** What the album may know about the sets of a season, newest moment first */
export function getPhotoSets(seasonId: number, locals: App.Locals) {
	const sets = db.prepare('SELECT * FROM photo_sets WHERE season_id = ? ORDER BY taken_on DESC, id DESC').all(seasonId) as SetRow[];
	const people = new Map((db.prepare('SELECT id, name, emoji FROM people').all() as { id: number; name: string; emoji: string }[]).map((p) => [p.id, { name: p.name, emoji: p.emoji }]));
	const photos = db.prepare('SELECT * FROM set_photos WHERE set_id = ? ORDER BY id');
	const ofSeason = 'JOIN people p ON p.id = r.person_id WHERE r.photo_id IN (SELECT f.id FROM set_photos f JOIN photo_sets s ON s.id = f.set_id WHERE s.season_id = ?)';
	type Row = { photo_id: number };
	const reactions = groupBy(db.prepare(`SELECT r.photo_id, r.person_id, p.name, r.emoji FROM set_reactions r ${ofSeason} ORDER BY p.name`).all(seasonId) as (Row & Reaction)[], (r) => r.photo_id);
	const replies = groupBy(db.prepare(`SELECT r.photo_id, r.id, r.person_id, p.name, r.text FROM set_replies r ${ofSeason} ORDER BY r.id`).all(seasonId) as (Row & FeedReply)[], (r) => r.photo_id);
	return sets.map((set) => {
		const editable = mayEditSet(set, locals);
		return {
			id: set.id,
			title: set.title,
			text: set.text,
			takenOn: set.taken_on,
			person: people.get(set.person_id ?? 0) ?? null,
			editable,
			photos: (photos.all(set.id) as SetPhoto[]).map((p) => ({
				/** For the `v` in its URL */
				v: p.photo.slice(0, 8),
				person: people.get(p.person_id ?? 0) ?? null,
				own: locals.personId !== undefined && p.person_id === locals.personId,
				reactions: (reactions.get(p.id) ?? []).map(({ person_id, name, emoji }) => ({ person_id, name, emoji })),
				replies: (replies.get(p.id) ?? []).map(({ id, person_id, name, text }) => ({ id, person_id, name, text })),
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
		for (const talk of ['set_reactions', 'set_replies']) db.prepare(`DELETE FROM ${talk} WHERE photo_id IN (SELECT id FROM set_photos WHERE set_id = ?)`).run(id);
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
export function findSetPhoto(setId: number, version: string): SetPhoto | undefined {
	if (!/^[0-9a-f]{8}$/.test(version)) return undefined;
	return db.prepare(`SELECT * FROM set_photos WHERE set_id = ? AND photo LIKE ? || '%'`).get(setId, version) as SetPhoto | undefined;
}

export function deleteSetPhoto(photo: SetPhoto): void {
	db.transaction(() => {
		for (const talk of ['set_reactions', 'set_replies']) db.prepare(`DELETE FROM ${talk} WHERE photo_id = ?`).run(photo.id);
		db.prepare('DELETE FROM set_photos WHERE id = ?').run(photo.id);
	})();
	removePhoto(photo.photo);
}

// What people say about one photo of a set, like feed_reactions and feed_replies do for an entry

export function getSetReactions(photoId: number): Reaction[] {
	return db.prepare('SELECT r.person_id, p.name, r.emoji FROM set_reactions r JOIN people p ON p.id = r.person_id WHERE r.photo_id = ?').all(photoId) as Reaction[];
}

/** null takes it back */
export function setSetReaction(photoId: number, personId: number, emoji: string | null): void {
	if (emoji) db.prepare('INSERT OR REPLACE INTO set_reactions (photo_id, person_id, emoji) VALUES (?, ?, ?)').run(photoId, personId, emoji);
	else db.prepare('DELETE FROM set_reactions WHERE photo_id = ? AND person_id = ?').run(photoId, personId);
}

export function getSetReplies(photoId: number): FeedReply[] {
	return db.prepare('SELECT r.id, r.person_id, p.name, r.text FROM set_replies r JOIN people p ON p.id = r.person_id WHERE r.photo_id = ? ORDER BY r.id').all(photoId) as FeedReply[];
}

/** Returns the id */
export function addSetReply(photoId: number, personId: number, text: string): number {
	return Number(db.prepare('INSERT INTO set_replies (photo_id, person_id, text) VALUES (?, ?, ?)').run(photoId, personId, text).lastInsertRowid);
}

/** With a person: only if it is theirs */
export function removeSetReply(photoId: number, replyId: number, personId?: number): boolean {
	return db.prepare('DELETE FROM set_replies WHERE id = ? AND photo_id = ? AND (? IS NULL OR person_id = ?)').run(replyId, photoId, personId ?? null, personId ?? null).changes > 0;
}
