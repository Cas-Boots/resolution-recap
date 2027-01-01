import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'recap-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const bucket = new Map<string, Buffer>();
let down = false;
const storage = createServer((req, res) => {
	const parts: Buffer[] = [];
	req.on('data', (c) => parts.push(c)).on('end', () => {
		if (down || !req.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) return res.writeHead(403).end();
		if (req.method === 'PUT') bucket.set(req.url!, Buffer.concat(parts));
		if (req.method === 'DELETE') bucket.delete(req.url!);
		const found = bucket.get(req.url!);
		res.writeHead(req.method === 'GET' && !found ? 404 : 200).end(req.method === 'GET' ? found : undefined);
	});
});

const db = await import('./db');
const photos = await import('./photos');
const { backupPhotos, photoBackupStatus } = await import('./photoBackup');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
let names: string[];

beforeAll(async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	await new Promise<void>((done) => storage.listen(0, done));
	process.env.PHOTO_BACKUP_URL = `http://localhost:${(storage.address() as AddressInfo).port}/recap/`;
	process.env.PHOTO_BACKUP_KEY_ID = 'id';
	process.env.PHOTO_BACKUP_SECRET = 'secret';
	names = [photos.savePhoto(jpeg), photos.savePhoto(jpeg)];
	db.createEntry({ seasonId: db.getActiveSeason()!.id, personId: 1, metricId: 1, entryDate: '2027-01-02', tags: 'gym', photos: names, byPersonId: 1 });
});
afterAll(() => storage.close());

it('says so when the storage refuses, and catches up later', async () => {
	down = true;
	await backupPhotos();
	expect(photoBackupStatus()).toMatchObject({ configured: true, total: 2, safe: 0, failed: true });
	down = false;
	await backupPhotos();
	expect([...bucket.keys()].sort()).toEqual(names.map((n) => `/recap/photos/${n}`).sort());
	expect(photoBackupStatus()).toMatchObject({ safe: 2, failed: false });
});

it('brings back a lost photo and never deletes it from the backup', async () => {
	rmSync(path.join(dir, 'photos'), { recursive: true });
	await backupPhotos();
	expect(bucket.size).toBe(2);
	expect(photos.readPhoto(names[0])).toEqual(jpeg);
});

it('deletes from the backup what somebody deleted in the app', async () => {
	const entry = db.getEntry(1)!;
	db.removeEntryPhoto(entry, names[1]);
	photos.removePhoto(names[1]);
	await backupPhotos();
	expect([...bucket.keys()]).toEqual([`/recap/photos/${names[0]}`]);
	expect(existsSync(path.join(dir, 'photos', names[1]))).toBe(false);
});
