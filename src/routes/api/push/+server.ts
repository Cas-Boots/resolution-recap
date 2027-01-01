import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { removePushSubscription, savePushSubscription } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { isPushEndpoint, pushPublicKey } from '$lib/server/push';
import { PushSubscriptionSchema } from '$lib/server/schemas';

export const GET: RequestHandler = ({ locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	return json({ publicKey: pushPublicKey() });
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const parsed = v.safeParse(PushSubscriptionSchema, await request.json());
	if (!parsed.success || !isPushEndpoint(parsed.output.endpoint)) return json({ error: 'Invalid subscription' }, { status: 400 });
	const { endpoint, keys } = parsed.output;
	savePushSubscription({ endpoint, ...keys, locale: locals.locale }, locals.personId);
	return json({ success: true }, { status: 201 });
};

// The address itself is the secret: whoever knows it, has the phone
export const DELETE: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const { endpoint } = await request.json();
	if (typeof endpoint === 'string') removePushSubscription(endpoint);
	return json({ success: true });
};
