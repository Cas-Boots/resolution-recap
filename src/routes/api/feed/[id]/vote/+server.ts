import * as v from 'valibot';
import { addView, getActiveSeason, getEntry, getFeedEntry, setOverruled, voteAgainst } from '$lib/server/db';
import { endpoint, notFound, problem } from '$lib/server/endpoint';
import { announceVotedOut } from '$lib/server/push';

const Vote = v.union([v.object({ against: v.boolean() }), v.object({ overrule: v.boolean() })]);

/**
 * "Does this count?" Participants vote with `against`. The tracker has no vote,
 * but can decide with `overrule` that an entry counts after all.
 */
export const POST = endpoint({ allow: ['tracker', 'participant'], body: Vote }, ({ params, body, locals }) => {
	if (locals.role === 'tracker') {
		if (!('overrule' in body)) return problem(400, 'Invalid input');
		const entry = getEntry(Number(params.id));
		if (!entry || entry.deleted_at) return notFound();
		setOverruled(entry.id, body.overrule);
		return { success: true };
	}

	if (!('against' in body)) return problem(400, 'Invalid input');
	const entry = getFeedEntry(Number(params.id));
	if (!entry || entry.season_id !== getActiveSeason()?.id) return notFound();
	if (entry.person_id === locals.personId) return problem(403, 'This is your own entry');
	if (entry.proof_status === 'ok') return problem(409, 'The tracker already decided');
	addView(entry.id, locals.personId!);
	const counts = voteAgainst(entry.id, locals.personId!, body.against);
	if (!counts && entry.proof_status !== 'rejected') announceVotedOut(entry.id);
	return { counts };
});
