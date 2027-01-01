import { createInviteToken, removeInviteToken } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';

export const POST = endpoint({ allow: ['manager'] }, () => Response.json({ token: createInviteToken() }, { status: 201 }));

export const DELETE = endpoint({ allow: ['manager'] }, () => {
	removeInviteToken();
	return { success: true };
});
