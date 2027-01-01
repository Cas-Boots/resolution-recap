import { approveCustomSport, mergeCustomSport } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { SportReviewSchema } from '#lib/server/schemas.ts';
import { isListedSport, parseSportName } from '#lib/sports.ts';

/** The admin decides about a sport somebody typed in: keep it as a new one, or count it as an existing one. */
export const POST = endpoint({ allow: ['manager'], body: SportReviewSchema }, ({ body, locals }) => {
	if (body.action === 'merge') {
		if (!isListedSport(body.into)) return problem(400, 'Unknown sport');
		return mergeCustomSport(body.id, body.into, locals.personId) ? { success: true } : notFound();
	}
	const name = parseSportName(body.name);
	if (!name) return problem(400, 'Invalid name');
	return approveCustomSport(body.id, name, body.emoji) ? { success: true } : notFound();
});
