import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { PageServerLoad } from './$types';

// Settings is now part of /admin; the old address may still be in somebody's bookmarks
export const load: PageServerLoad = () => redirect(308, `${base}/admin/people`);
