import type { PageServerLoad } from './$types';
import { getCustomSportsWithUse } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	return { sports: getCustomSportsWithUse() };
};
