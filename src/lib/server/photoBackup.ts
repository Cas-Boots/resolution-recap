import { AwsClient } from 'aws4fetch';
import { addPhotoBackup, forgetPhotoBackup, getPhotoBackups, getPhotosInUse } from './db';
import { hasPhoto, readPhoto, restorePhoto } from './photos';

// The photos only live on the server. This keeps a copy in a private bucket (Cloudflare R2, or any other
// storage that speaks S3) and brings back what is missing here, for example after the server was lost.

const EVERY_MS = 60 * 60_000;
const TIMEOUT_MS = 30_000;

let state: { checkedAt: string | null; failed: boolean } = { checkedAt: null, failed: false };
let running = false;

function target() {
	const { PHOTO_BACKUP_URL: url, PHOTO_BACKUP_KEY_ID: accessKeyId, PHOTO_BACKUP_SECRET: secretAccessKey } = process.env;
	if (!url || !accessKeyId || !secretAccessKey) return null;
	const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 2 });
	return async (method: 'GET' | 'PUT' | 'DELETE', name: string, body?: Buffer): Promise<Response> => {
		const res = await client.fetch(`${url.replace(/\/+$/, '')}/photos/${name}`, {
			method,
			body: body && new Uint8Array(body),
			headers: body && { 'Content-Type': 'image/jpeg' },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (!res.ok && !(res.status === 404 && method !== 'PUT')) throw new Error(`${method} answered ${res.status}`);
		return res;
	};
}

export async function backupPhotos(): Promise<void> {
	const send = target();
	if (!send || running) return;
	running = true;
	try {
		const backups = getPhotoBackups();
		const safe = new Set(backups.filter((b) => !b.removed).map((b) => b.name));
		for (const name of getPhotosInUse()) {
			if (hasPhoto(name)) {
				if (safe.has(name)) continue;
				await send('PUT', name, readPhoto(name)!);
				addPhotoBackup(name);
			} else {
				const res = await send('GET', name);
				if (!res.ok) continue;
				restorePhoto(name, Buffer.from(await res.arrayBuffer()));
				addPhotoBackup(name);
			}
		}
		// Only what somebody deleted in the app. A file that is merely missing here is never deleted there.
		for (const { name } of backups.filter((b) => b.removed)) {
			await send('DELETE', name);
			forgetPhotoBackup(name);
		}
		state = { checkedAt: new Date().toISOString(), failed: false };
	} catch (e) {
		state = { ...state, failed: true };
		console.error('Photo backup failed:', (e as Error).message);
	} finally {
		running = false;
	}
}

export interface PhotoBackupStatus {
	configured: boolean;
	total: number;
	safe: number;
	checkedAt: string | null;
	failed: boolean;
}

export function photoBackupStatus(): PhotoBackupStatus {
	const inUse = getPhotosInUse();
	const safe = new Set(getPhotoBackups().map((b) => b.name));
	return { configured: !!target(), total: inUse.length, safe: inUse.filter((name) => safe.has(name)).length, ...state };
}

/** Whether the last copy went wrong */
export const photoBackupFailed = (): boolean => !!target() && state.failed;

export function startPhotoBackup(): void {
	if (!target()) return;
	setTimeout(() => void backupPhotos(), 30_000).unref();
	setInterval(() => void backupPhotos(), EVERY_MS).unref();
}
