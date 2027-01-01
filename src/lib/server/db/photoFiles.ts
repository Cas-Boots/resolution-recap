import { db } from './connection';

/** Every photo that somebody can still get to see */
export function getPhotosInUse(): string[] {
	return db.prepare(`
		SELECT photo FROM entries WHERE photo IS NOT NULL
		UNION SELECT photo FROM entry_photos
		UNION SELECT photo FROM set_photos
		UNION SELECT photo FROM people WHERE photo IS NOT NULL
	`).pluck().all() as string[];
}

/** What is in the photo backup; `removed` ones still have to be deleted there. */
export function getPhotoBackups(): { name: string; removed: number }[] {
	return db.prepare('SELECT name, removed FROM photo_backups').all() as { name: string; removed: number }[];
}

export function addPhotoBackup(name: string): void {
	db.prepare('INSERT OR IGNORE INTO photo_backups (name) VALUES (?)').run(name);
}

export function markPhotoRemoved(name: string): void {
	db.prepare('UPDATE photo_backups SET removed = 1 WHERE name = ?').run(name);
}

export function forgetPhotoBackup(name: string): void {
	db.prepare('DELETE FROM photo_backups WHERE name = ?').run(name);
}
