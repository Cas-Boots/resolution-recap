import type { PageServerLoad } from './$types';
import { getAllSeasons } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	return { seasons: getAllSeasons().sort((a, b) => b.year - a.year) };
};
