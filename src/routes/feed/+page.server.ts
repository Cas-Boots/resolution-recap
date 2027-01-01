import type { PageServerLoad } from './$types';
import { getActiveMetrics, getFeed, getGroupStreak } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

// Photos of the last days from everybody. No totals here: the standings stay a surprise.
export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'tracker', 'participant');
	return {
		streak: getGroupStreak(),
		personId: locals.personId ?? null,
		sportingMetricId: getActiveMetrics().find((m) => m.name.toLowerCase() === 'sporting')?.id ?? null,
		posts: getFeed().map((e) => ({
			id: e.id,
			own: e.person_id === locals.personId,
			person: { name: e.person_name, emoji: e.person_emoji },
			metric: { id: e.metric_id, name: e.metric_name, name_nl: e.metric_name_nl, emoji: e.metric_emoji },
			sport: e.tags,
			caption: e.caption,
			entryDate: e.entry_date,
			postedAt: e.created_at,
			photo: e.photo!.slice(0, 8),
			reactions: e.reactions,
			replies: e.replies,
			/** Only for who posted it */
			seenBy: e.person_id === locals.personId ? e.seenBy : null
		}))
	};
};
