import { json } from '@sveltejs/kit';
import { createInviteToken, removeInviteToken } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';

export const POST = endpoint({ allow: ['tracker'] }, () => json({ token: createInviteToken() }, { status: 201 }));

export const DELETE = endpoint({ allow: ['tracker'] }, () => {
	removeInviteToken();
	return { success: true };
});
