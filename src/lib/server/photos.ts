import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { markPhotoRemoved } from './db';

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

/** Saves photos and passes on their names. When storing those fails, the files are removed again. */
export function withSavedPhotos<T>(photos: Buffer[], store: (names: string[]) => T): T {
	const names: string[] = [];
	try {
		for (const bytes of photos) names.push(savePhoto(bytes));
		return store(names);
	} catch (e) {
		names.forEach(removePhoto);
		throw e;
	}
}

export const hasPhoto = (name: string) => PHOTO_NAME.test(name) && existsSync(path.join(photoDir(), name));

/** Puts a photo from the backup back in its place */
export function restorePhoto(name: string, bytes: Buffer): void {
	if (!PHOTO_NAME.test(name)) return;
	mkdirSync(photoDir(), { recursive: true });
	// In two steps, so a full disk never leaves half a photo under the real name
	const target = path.join(photoDir(), name);
	writeFileSync(`${target}.part`, bytes);
	renameSync(`${target}.part`, target);
}

export function readPhoto(name: string): Buffer | null {
	if (!PHOTO_NAME.test(name)) return null;
	try {
		return readFileSync(path.join(photoDir(), name));
	} catch {
		return null;
	}
}

// The server is small: one picture at a time, nothing kept in memory
sharp.concurrency(1);
sharp.cache(false);

const SIZES = {
	/** A square for lists and the album */
	small: { suffix: '', resize: { width: 360, height: 360 } },
	/** As wide as the feed on a phone; who opens the photo gets the real one */
	medium: { suffix: '-medium', resize: { width: 800, withoutEnlargement: true } }
};
export type PhotoSize = keyof typeof SIZES;

const thumbPath = (name: string, size: PhotoSize) => path.join(photoDir(), 'thumbs', name.replace(/\.jpg$/, `${SIZES[size].suffix}.webp`));

/** A smaller version, made the first time somebody asks for it. Null when that fails. */
export async function readThumb(name: string, size: PhotoSize): Promise<Buffer | null> {
	if (!PHOTO_NAME.test(name)) return null;
	try {
		return readFileSync(thumbPath(name, size));
	} catch {
		// Not made yet
	}
	try {
		const thumb = await sharp(path.join(photoDir(), name)).resize(SIZES[size].resize).webp({ quality: 70 }).toBuffer();
		mkdirSync(path.join(photoDir(), 'thumbs'), { recursive: true });
		writeFileSync(thumbPath(name, size), thumb);
		return thumb;
	} catch {
		return null;
	}
}

const shapes = new Map<string, { width: number; height: number }>();

/** Width and height, so a page can keep room for the photo. Null when the file is missing. */
export async function photoShape(name: string): Promise<{ width: number; height: number } | null> {
	if (!PHOTO_NAME.test(name)) return null;
	const known = shapes.get(name);
	if (known) return known;
	try {
		const { width, height } = await sharp(path.join(photoDir(), name)).metadata();
		const shape = { width, height };
		shapes.set(name, shape);
		return shape;
	} catch {
		return null;
	}
}

export function removePhoto(name: string): void {
	if (!PHOTO_NAME.test(name)) return;
	rmSync(path.join(photoDir(), name), { force: true });
	for (const size of Object.keys(SIZES) as PhotoSize[]) rmSync(thumbPath(name, size), { force: true });
	shapes.delete(name);
	markPhotoRemoved(name);
}
