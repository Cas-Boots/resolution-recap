import type { PageServerLoad } from './$types';
import { requireManager } from '#lib/server/auth.ts';
import { photoBackupStatus } from '#lib/server/photoBackup.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	return { photoBackup: photoBackupStatus() };
};
