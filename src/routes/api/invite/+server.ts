import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createInviteToken, removeInviteToken } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';

export const POST: RequestHandler = async ({ locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;
	return json({ token: createInviteToken() }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;
	removeInviteToken();
	return json({ success: true });
};
