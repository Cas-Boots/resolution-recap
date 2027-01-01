import { BACKUP_TOKEN } from '$app/env/private';
import { timingSafeEqual } from 'node:crypto';

/** Checks `Authorization: Bearer <BACKUP_TOKEN>`. Never in the URL, because those end up in logs. */
export function isAuthorizedBackup(authHeader: string | null): boolean {
	const expected = Buffer.from(BACKUP_TOKEN ?? '');
	if (expected.length < 32) return false;
	const provided = Buffer.from(authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
	return provided.length === expected.length && timingSafeEqual(provided, expected);
}
