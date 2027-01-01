import { FEED_DAYS, VOTES_NEEDED } from '#lib/feed.ts';
import { groupBy } from '#lib/groupBy.ts';
import { localDateString } from '#lib/seasonRules.ts';
import { db } from './connection';
import { getEntry } from './entries';
import type { Entry } from './types';

// Photos the whole group can see: the last days in the feed, the whole year in the album
export interface FeedEntry extends Entry {
	person_name: string;
	person_emoji: string;
	metric_name: string;
	metric_name_nl: string | null;
	metric_emoji: string;
}

const GROUP_QUERY = `
	SELECT e.*, p.name AS person_name, p.emoji AS person_emoji, m.name AS metric_name, m.name_nl AS metric_name_nl, m.emoji AS metric_emoji
	FROM entries e JOIN people p ON p.id = e.person_id JOIN metrics m ON m.id = e.metric_id
	WHERE e.photo IS NOT NULL AND e.deleted_at IS NULL AND p.is_active = 1
`;

const SHARED = 'AND e.shared = 1';

const IN_FEED = `AND e.created_at >= datetime('now', '-${FEED_DAYS} days')`;

export interface FeedReply {
	id: number;
	person_id: number;
	name: string;
	text: string;
}

export interface Post extends FeedEntry {
	photos: string[];
	reactions: { person_id: number; name: string; emoji: string }[];
	replies: FeedReply[];
	votes: { person_id: number; name: string }[];
	seenBy: string[];
}

/** Adds everything that hangs on an entry */
function asPosts(entries: FeedEntry[]): Post[] {
	type Row = { entry_id: number; person_id: number; name: string };
	// The feed only has the newest ones: then don't read everything of the past years
	const first = entries.reduce((min, e) => Math.min(min, e.id), Number.MAX_SAFE_INTEGER);
	const byEntry = <T extends { entry_id: number }>(sql: string) => groupBy(db.prepare(sql).all(first) as T[], (row) => row.entry_id);
	const photos = byEntry<{ entry_id: number; photo: string }>('SELECT entry_id, photo FROM entry_photos WHERE entry_id >= ? ORDER BY id');
	const reactions = byEntry<Row & { emoji: string }>('SELECT r.entry_id, r.person_id, p.name, r.emoji FROM feed_reactions r JOIN people p ON p.id = r.person_id WHERE r.entry_id >= ? ORDER BY p.name');
	const replies = byEntry<Row & FeedReply>('SELECT r.entry_id, r.id, r.person_id, p.name, r.text FROM feed_replies r JOIN people p ON p.id = r.person_id WHERE r.entry_id >= ? ORDER BY r.id');
	const votes = byEntry<Row>('SELECT v.entry_id, v.person_id, p.name FROM entry_votes v JOIN people p ON p.id = v.person_id WHERE v.entry_id >= ? AND p.is_active = 1 ORDER BY p.name');
	const views = byEntry<Row>('SELECT v.entry_id, v.person_id, p.name FROM feed_views v JOIN people p ON p.id = v.person_id WHERE v.entry_id >= ? ORDER BY p.name');
	return entries.map((e) => ({
		...e,
		photos: [e.photo!, ...(photos.get(e.id) ?? []).map((p) => p.photo)],
		reactions: (reactions.get(e.id) ?? []).map(({ person_id, name, emoji }) => ({ person_id, name, emoji })),
		replies: (replies.get(e.id) ?? []).map(({ id, person_id, name, text }) => ({ id, person_id, name, text })),
		votes: (votes.get(e.id) ?? []).map(({ person_id, name }) => ({ person_id, name })),
		seenBy: (views.get(e.id) ?? []).map((v) => v.name)
	}));
}

export function getFeed(): Post[] {
	return asPosts(db.prepare(`${GROUP_QUERY} ${SHARED} ${IN_FEED} ORDER BY e.id DESC LIMIT 100`).all() as FeedEntry[]);
}

/** All photos of a season, newest day first. `all`: also those from before people knew that the group would see them */
export function getAlbum(seasonId: number, all: boolean): Post[] {
	return asPosts(db.prepare(`${GROUP_QUERY} ${all ? '' : SHARED} AND e.season_id = ? ORDER BY e.entry_date DESC, e.id DESC`).all(seasonId) as FeedEntry[]);
}

/** The entry if the group may see it */
export function getFeedEntry(id: number): FeedEntry | undefined {
	return db.prepare(`${GROUP_QUERY} ${SHARED} AND e.id = ?`).get(id) as FeedEntry | undefined;
}

/** Still in the feed, or only in the album by now? */
export function isInFeed(id: number): boolean {
	return !!db.prepare(`${GROUP_QUERY} ${SHARED} ${IN_FEED} AND e.id = ?`).get(id);
}

/** Id of the newest photo somebody else posted, for the dot in the menu */
export function getLatestFeedId(personId?: number): number {
	return (db.prepare(`SELECT MAX(id) AS id FROM (${GROUP_QUERY} ${SHARED} ${IN_FEED} AND e.person_id IS NOT ?)`).get(personId ?? null) as { id: number | null }).id ?? 0;
}

/**
 * Days in a row that somebody in the group posted a photo. For the group as a whole:
 * they keep it going together. Today does not break it until the day is over.
 */
export function getGroupStreak(): { days: number; today: boolean } {
	const times = db.prepare(`
		SELECT e.created_at FROM entries e JOIN people p ON p.id = e.person_id
		WHERE e.shared = 1 AND e.photo IS NOT NULL AND e.deleted_at IS NULL AND p.is_active = 1
	`).pluck().all() as string[];
	const posted = new Set(times.map((time) => localDateString(new Date(`${time.replace(' ', 'T')}Z`))));
	const day = new Date();
	day.setHours(12, 0, 0, 0);
	const today = posted.has(localDateString(day));
	let days = today ? 1 : 0;
	for (;;) {
		day.setDate(day.getDate() - 1);
		if (!posted.has(localDateString(day))) return { days, today };
		days++;
	}
}

export function getFeedReplies(entryId: number): FeedReply[] {
	return db.prepare('SELECT r.id, r.person_id, p.name, r.text FROM feed_replies r JOIN people p ON p.id = r.person_id WHERE r.entry_id = ? ORDER BY r.id').all(entryId) as FeedReply[];
}

export function countReplies(entryId: number, personId: number): number {
	return db.prepare('SELECT COUNT(*) FROM feed_replies WHERE entry_id = ? AND person_id = ?').pluck().get(entryId, personId) as number;
}

/** Returns the id */
export function addReply(entryId: number, personId: number, text: string): number {
	return Number(db.prepare('INSERT INTO feed_replies (entry_id, person_id, text) VALUES (?, ?, ?)').run(entryId, personId, text).lastInsertRowid);
}

/** With a person: only if it is theirs */
export function removeReply(entryId: number, replyId: number, personId?: number): boolean {
	return db.prepare('DELETE FROM feed_replies WHERE id = ? AND entry_id = ? AND (? IS NULL OR person_id = ?)').run(replyId, entryId, personId ?? null, personId ?? null).changes > 0;
}

export function addView(entryId: number, personId: number): void {
	db.prepare('INSERT OR IGNORE INTO feed_views (entry_id, person_id) VALUES (?, ?)').run(entryId, personId);
}

export function getFeedReactions(entryId: number): { person_id: number; name: string; emoji: string }[] {
	return db.prepare('SELECT r.person_id, p.name, r.emoji FROM feed_reactions r JOIN people p ON p.id = r.person_id WHERE r.entry_id = ?')
		.all(entryId) as { person_id: number; name: string; emoji: string }[];
}

export function setReaction(entryId: number, personId: number, emoji: string | null): void {
	if (emoji) db.prepare('INSERT OR REPLACE INTO feed_reactions (entry_id, person_id, emoji) VALUES (?, ?, ?)').run(entryId, personId, emoji);
	else db.prepare('DELETE FROM feed_reactions WHERE entry_id = ? AND person_id = ?').run(entryId, personId);
}

/** Follows the votes, unless a manager already decided */
function applyVotes(entryId: number): void {
	db.prepare(`
		UPDATE entries SET proof_status = CASE WHEN (
			SELECT COUNT(*) FROM entry_votes v JOIN people p ON p.id = v.person_id WHERE v.entry_id = entries.id AND p.is_active = 1
		) >= ? THEN 'rejected' END
		WHERE id = ? AND proof_status IS NOT 'ok'
	`).run(VOTES_NEEDED, entryId);
}

/** Somebody thinks this should not count, or changes their mind. Returns whether it counts now. */
export function voteAgainst(entryId: number, personId: number, against: boolean): boolean {
	return db.transaction(() => {
		if (against) db.prepare('INSERT OR IGNORE INTO entry_votes (entry_id, person_id) VALUES (?, ?)').run(entryId, personId);
		else db.prepare('DELETE FROM entry_votes WHERE entry_id = ? AND person_id = ?').run(entryId, personId);
		applyVotes(entryId);
		return getEntry(entryId)?.proof_status !== 'rejected';
	})();
}

/** A manager says that it counts whatever the votes are, or leaves it to the group again. */
export function setOverruled(entryId: number, overruled: boolean): void {
	db.transaction(() => {
		db.prepare('UPDATE entries SET proof_status = ? WHERE id = ?').run(overruled ? 'ok' : null, entryId);
		if (!overruled) applyVotes(entryId);
	})();
}
