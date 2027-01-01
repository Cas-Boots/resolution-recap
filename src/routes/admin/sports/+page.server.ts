import type { PageServerLoad } from './$types';
import { getCustomSportsWithUse } from '$lib/server/db';
import { requireManager } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	return { sports: getCustomSportsWithUse() };
};
