import { getActiveSeason, getSportingMetric, type Post as Row } from './db';

/** What a page may know about a photo in the feed or the album */
export function toPosts(rows: Row[], locals: App.Locals) {
	const sportingId = getSportingMetric()?.id;
	const activeId = getActiveSeason()?.id;
	// The same person and metric hundreds of times: sent once when it is one object
	const people = new Map<number, { name: string; emoji: string }>();
	const metrics = new Map<number, { name: string; name_nl: string | null; emoji: string }>();
	const once = <T>(known: Map<number, T>, id: number, make: () => T) => known.get(id) ?? known.set(id, make()).get(id)!;
	return rows.map((e) => ({
		id: e.id,
		own: e.person_id === locals.personId,
		/** False for photos from before people knew that the group would see them: only managers get those */
		shared: e.shared === 1,
		person: once(people, e.person_id, () => ({ name: e.person_name, emoji: e.person_emoji })),
		metric: once(metrics, e.metric_id, () => ({ name: e.metric_name, name_nl: e.metric_name_nl, emoji: e.metric_emoji })),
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
		/** A manager decided that it counts */
		overruled: e.proof_status === 'ok',
		votable: e.season_id === activeId,
		/** Only for who posted it */
		seenBy: e.person_id === locals.personId ? e.seenBy : null
	}));
}

export type Post = ReturnType<typeof toPosts>[number];
