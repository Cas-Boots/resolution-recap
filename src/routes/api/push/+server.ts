import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { getPushChoices, removePushSubscription, savePushSubscription, setPushChoices } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { isPushEndpoint, pushPublicKey } from '$lib/server/push';
import { PushChoicesSchema, PushSubscriptionSchema } from '$lib/server/schemas';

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
	// Still this person's phone while it is used for managing
	const personId = locals.sessions.find((s) => s.role === 'participant')?.personId;
	savePushSubscription({ endpoint, ...keys, locale: locals.locale }, personId);
	return json(getPushChoices(endpoint), { status: 201 });
};

/** What this phone wants to hear about */
export const PATCH: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const parsed = v.safeParse(PushChoicesSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input' }, { status: 400 });
	const { endpoint, ...choices } = parsed.output;
	return setPushChoices(endpoint, choices) ? json({ success: true }) : json({ error: 'Not found' }, { status: 404 });
};

// The address itself is the secret: whoever knows it, has the phone
export const DELETE: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const { endpoint } = await request.json();
	if (typeof endpoint === 'string') removePushSubscription(endpoint);
	return json({ success: true });
};
