import type { PageServerLoad } from './$types';
import { requireManager } from '$lib/server/auth';
import { photoBackupStatus } from '$lib/server/photoBackup';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	return { photoBackup: photoBackupStatus() };
};
