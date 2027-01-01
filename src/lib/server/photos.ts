import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Photos live next to the database on the same volume, not inside it: the daily
// backup commits a full copy of the database to git, which photos would bloat.
const MAX_PHOTO_BYTES = 350 * 1024;
const PHOTO_NAME = /^[0-9a-f-]{36}\.jpg$/;

function photoDir(): string {
	return path.join(path.dirname(process.env.DB_PATH || './data/resolution-recap.db'), 'photos');
}

/** Decodes a base64 JPEG; returns null if it is not a JPEG or is too large. */
export function decodePhoto(base64: string): Buffer | null {
	const bytes = Buffer.from(base64, 'base64');
	const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
	return isJpeg && bytes.length <= MAX_PHOTO_BYTES ? bytes : null;
}

export function savePhoto(bytes: Buffer): string {
	const name = `${randomUUID()}.jpg`;
	mkdirSync(photoDir(), { recursive: true });
	writeFileSync(path.join(photoDir(), name), bytes);
	return name;
}

export function readPhoto(name: string): Buffer | null {
	if (!PHOTO_NAME.test(name)) return null;
	try {
		return readFileSync(path.join(photoDir(), name));
	} catch {
		return null;
	}
}

export function removePhoto(name: string): void {
	if (PHOTO_NAME.test(name)) rmSync(path.join(photoDir(), name), { force: true });
}
