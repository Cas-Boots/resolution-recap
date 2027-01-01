import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { setProofStatus } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { ProofReviewSchema } from '$lib/server/schemas';

export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;

	const parsed = v.safeParse(ProofReviewSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { ids, status, note } = parsed.output;
	setProofStatus(ids, status, status === 'rejected' ? note || null : null);
	return json({ success: true });
};
