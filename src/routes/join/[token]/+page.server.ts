import type { PageServerLoad } from './$types';
import { getActivePeople, getPersonIdsWithPin, isInviteToken } from '#lib/server/db/index.ts';

// Public page: only show names to someone who has the link
export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
	if (!isInviteToken(params.token)) return { valid: false, people: [] };
	const claimed = getPersonIdsWithPin();
	return {
		valid: true,
		people: getActivePeople()
			.filter((p) => !p.is_manager && !claimed.includes(p.id))
			.map(({ id, name, emoji }) => ({ id, name, emoji }))
	};
};
