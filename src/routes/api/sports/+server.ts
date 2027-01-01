import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { approveCustomSport, mergeCustomSport } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { SportReviewSchema } from '$lib/server/schemas';
import { isListedSport, parseSportName } from '$lib/sports';

// The admin decides about a sport somebody typed in: keep it as a new one, or count it as an existing one
export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'admin');
	if (deny) return deny;

	const parsed = v.safeParse(SportReviewSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const input = parsed.output;

	if (input.action === 'merge') {
		if (!isListedSport(input.into)) return json({ error: 'Unknown sport' }, { status: 400 });
		if (!mergeCustomSport(input.id, input.into)) return json({ error: 'Not found' }, { status: 404 });
	} else {
		const name = parseSportName(input.name);
		if (!name) return json({ error: 'Invalid name' }, { status: 400 });
		if (!approveCustomSport(input.id, name, input.emoji)) return json({ error: 'Not found' }, { status: 404 });
	}
	return json({ success: true });
};
