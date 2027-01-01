import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addView, getActiveSeason, getEntry, getFeedEntry, setOverruled, voteAgainst } from '$lib/server/db';
import { checkAuth } from '$lib/server/handlers';
import { announceVotedOut } from '$lib/server/push';

/**
 * "Does this count?" Participants vote with `against`. The tracker has no vote,
 * but can decide with `overrule` that an entry counts after all.
 */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const body = await request.json();
	if (locals.role === 'tracker') {
		const entry = getEntry(Number(params.id));
		if (!entry || entry.deleted_at) return json({ error: 'Not found' }, { status: 404 });
		if (typeof body?.overrule !== 'boolean') return json({ error: 'Invalid input' }, { status: 400 });
		setOverruled(entry.id, body.overrule);
		return json({ success: true });
	}

	if (typeof body?.against !== 'boolean') return json({ error: 'Invalid input' }, { status: 400 });
	const entry = getFeedEntry(Number(params.id));
	if (!entry || entry.season_id !== getActiveSeason()?.id) return json({ error: 'Not found' }, { status: 404 });
	if (entry.person_id === locals.personId) return json({ error: 'This is your own entry' }, { status: 403 });
	if (entry.proof_status === 'ok') return json({ error: 'The tracker already decided' }, { status: 409 });
	addView(entry.id, locals.personId!);
	const counts = voteAgainst(entry.id, locals.personId!, body.against);
	if (!counts && entry.proof_status !== 'rejected') announceVotedOut(entry.id);
	return json({ counts });
};
