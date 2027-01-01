import { json } from '@sveltejs/kit';
import { getPushChoices, removePushSubscription, savePushSubscription, setPushChoices } from '$lib/server/db';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { isPushEndpoint, pushPublicKey } from '$lib/server/push';
import { PushChoicesSchema, PushEndpointSchema, PushSubscriptionSchema } from '$lib/server/schemas';

export const GET = endpoint({ allow: ['person', 'manager'] }, () => ({ publicKey: pushPublicKey() }));

export const POST = endpoint({ allow: ['person', 'manager'], body: PushSubscriptionSchema }, ({ body, locals }) => {
	if (!isPushEndpoint(body.endpoint)) return problem(400, 'Invalid subscription');
	savePushSubscription({ endpoint: body.endpoint, ...body.keys, locale: locals.locale }, locals.personId);
	return json(getPushChoices(body.endpoint), { status: 201 });
});

/** What this phone wants to hear about */
export const PATCH = endpoint({ allow: ['person', 'manager'], body: PushChoicesSchema }, ({ body }) => {
	const { endpoint: address, ...choices } = body;
	return setPushChoices(address, choices) ? { success: true } : notFound();
});

/** The address itself is the secret: whoever knows it, has the phone. */
export const DELETE = endpoint({ allow: ['person', 'manager'], body: PushEndpointSchema }, ({ body }) => {
	removePushSubscription(body.endpoint);
	return { success: true };
});
