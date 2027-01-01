import * as v from 'valibot';
import { addView, getActiveSeason, getEntry, getFeedEntry, setOverruled, voteAgainst } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { announceVotedOut } from '#lib/server/push.ts';

const Vote = v.union([v.object({ against: v.boolean() }), v.object({ overrule: v.boolean() })]);

/**
 * "Does this count?" Everybody can vote with `against`. A manager can decide with `overrule` that an
 * entry counts after all.
 */
export const POST = endpoint({ allow: ['person', 'manager'], body: Vote }, ({ params, body, locals }) => {
	if ('overrule' in body) {
		if (!locals.isManager) return problem(403, 'Only for managers');
		const entry = getEntry(Number(params.id));
		if (!entry || entry.deleted_at) return notFound();
		setOverruled(entry.id, body.overrule);
		return { success: true };
	}

	if (locals.personId === undefined) return problem(403, 'Only people in the group can vote');
	const entry = getFeedEntry(Number(params.id));
	if (!entry || entry.season_id !== getActiveSeason()?.id) return notFound();
	if (entry.person_id === locals.personId) return problem(403, 'This is your own entry');
	if (entry.proof_status === 'ok') return problem(409, 'A manager already decided');
	addView(entry.id, locals.personId);
	const counts = voteAgainst(entry.id, locals.personId, body.against);
	if (!counts && entry.proof_status !== 'rejected') announceVotedOut(entry.id);
	return { counts };
});
