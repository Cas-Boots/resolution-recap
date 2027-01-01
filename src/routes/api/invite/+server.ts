import { json } from '@sveltejs/kit';
import { createInviteToken, removeInviteToken } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';

export const POST = endpoint({ allow: ['manager'] }, () => json({ token: createInviteToken() }, { status: 201 }));

export const DELETE = endpoint({ allow: ['manager'] }, () => {
	removeInviteToken();
	return { success: true };
});
