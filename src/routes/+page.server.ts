import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

// Opening the app. Without a login the layout shows where to enter the PIN
export const load: PageServerLoad = ({ locals }) => {
	if (locals.personId !== undefined) redirect(302, resolve('log'));
	if (locals.isManager) redirect(302, resolve('admin'));
};
