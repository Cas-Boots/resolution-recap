import { getActiveMetrics, getActiveSeason, type Post as Row } from './db';

/** What a page may know about a photo in the feed or the album */
export function toPosts(rows: Row[], locals: App.Locals) {
	const sportingId = getActiveMetrics().find((m) => m.name.toLowerCase() === 'sporting')?.id;
	const activeId = getActiveSeason()?.id;
	return rows.map((e) => ({
		id: e.id,
		own: e.person_id === locals.personId,
		person: { name: e.person_name, emoji: e.person_emoji },
		metric: { name: e.metric_name, name_nl: e.metric_name_nl, emoji: e.metric_emoji },
		sport: e.metric_id === sportingId ? e.tags : null,
		caption: e.caption,
		entryDate: e.entry_date,
		postedAt: e.created_at,
		/** For the `v` in the URL of each photo */
		photos: e.photos.map((photo) => photo.slice(0, 8)),
		reactions: e.reactions,
		replies: e.replies,
		/** Who thinks it should not count */
		votes: e.votes,
		votedOut: e.proof_status === 'rejected',
		/** The tracker decided that it counts */
		overruled: e.proof_status === 'ok',
		votable: e.season_id === activeId,
		/** Only for who posted it */
		seenBy: e.person_id === locals.personId ? e.seenBy : null
	}));
}

export type Post = ReturnType<typeof toPosts>[number];
