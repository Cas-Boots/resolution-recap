import type { PageServerLoad } from './$types';
import { getCustomSportsWithUse } from '#lib/server/db/index.ts';
import { requireManager } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);
	return { sports: getCustomSportsWithUse() };
};
