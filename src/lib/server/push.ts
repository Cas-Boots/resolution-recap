import { generateVAPIDKeys, sendNotification } from 'web-push';
import { translateMetric } from '#lib/i18n.ts';
import { localDateString } from '#lib/seasonRules.ts';
import { canonicalSportTag, findSport } from '#lib/sports.ts';
import { translations } from '#lib/i18n.ts';
import { isCake } from '#lib/metrics.ts';
import { findSetPhoto, getPhotoSet, getSetReactions, getSetReplies, type SetPhoto } from './photoSets';
import { getAllPeople, getFeedEntry, getFeedReactions, getFeedReplies, getPushSubscriptions, getPushSubscriptionsOf, getSetting, isInFeed, removePushSubscription, setSetting, type FeedReply, type PushSubscriptionRow } from './db';

// Long enough to undo an entry before everybody hears about it
const DELAY_MS = 30_000;
const REACTION_DELAY_MS = 8_000;
const REPLY_DELAY_MS = 3_000;

// The only places browsers hand out push addresses for. Without this list a participant
// could make the server send requests to any address.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
	try {
		const url = new URL(endpoint);
		return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
	} catch {
		return false;
	}
}

/** The key pair that identifies this app to the push services; made once and kept in the database. */
function vapidKeys(): { publicKey: string; privateKey: string } {
	const stored = getSetting('vapid_keys');
	if (stored) return JSON.parse(stored);
	const keys = generateVAPIDKeys();
	setSetting('vapid_keys', JSON.stringify(keys));
	return keys;
}

export function pushPublicKey(): string {
	return vapidKeys().publicKey;
}

/** Tells everybody else about a new photo in the feed. Does not hold up the request. */
export function announceEntry(id: number): void {
	setTimeout(() => void send(id).catch((e) => console.error('Push failed:', (e as Error).message)), DELAY_MS).unref();
}

async function send(id: number): Promise<void> {
	const entry = getFeedEntry(id);
	if (!entry) return; // undone in the meantime
	// Catching up on last week is no news
	const yesterday = new Date();
	yesterday.setDate(yesterday.getDate() - 1);
	if (entry.entry_date < localDateString(yesterday)) return;

	const sport = entry.tags ? findSport(canonicalSportTag(entry.tags)) : undefined;
	await deliver(getPushSubscriptions(entry.person_id), `entry-${id}`, (nl) => {
		const what = sport
			? `${sport.emoji} ${translations[nl ? 'nl' : 'en'].sports[sport.translationKey] ?? sport.englishLabel}`
			: translateMetric(entry.metric_name, nl ? 'nl' : 'en', entry.metric_name_nl);
		const title = sport
			? nl ? `${entry.person_name} heeft gesport!` : `${entry.person_name} worked out!`
			: isCake(entry.metric_name)
				? nl ? `${entry.person_name} heeft taart gegeten!` : `${entry.person_name} had cake!`
				: entry.person_name;
		const body = entry.caption ? `${sport ? `${what}: ` : ''}${entry.caption}` : sport ? what : nl ? 'Bekijk de foto.' : 'See the photo.';
		return { title, body };
	});
}

/** A photo somebody reacts to, in the feed or in a set */
interface Photo {
	/** Part of the tag, so notifications about the same thing replace each other */
	key: string;
	personId: number | null;
	personName: string | null;
	url: string;
	reactions: { person_id: number; name: string; emoji: string }[];
	replies: FeedReply[];
}

function entryPhoto(id: number): Photo | undefined {
	const entry = getFeedEntry(id);
	return entry && {
		key: String(id),
		personId: entry.person_id,
		personName: entry.person_name,
		url: isInFeed(id) ? '/feed' : `/album?season=${entry.season_id}&entry=${id}`,
		reactions: getFeedReactions(id),
		replies: getFeedReplies(id)
	};
}

function setPhoto({ id, set_id, photo }: SetPhoto): Photo | undefined {
	const version = photo.slice(0, 8);
	const set = getPhotoSet(set_id);
	const found = findSetPhoto(set_id, version);
	return set && found && {
		key: `set-${id}`,
		personId: found.person_id,
		personName: getAllPeople().find((p) => p.id === found.person_id)?.name ?? null,
		url: `/album?season=${set.season_id}&set=${set_id}&photo=${version}`,
		reactions: getSetReactions(id),
		replies: getSetReplies(id)
	};
}

const waiting = new Set<string>();

/** Tells somebody that their photo got a reaction. Waits a moment, so changing your mind gives one notification. */
function announceReactionTo(id: string, personId: number, find: () => Photo | undefined): void {
	const key = `${id}-${personId}`;
	if (waiting.has(key)) return;
	waiting.add(key);
	setTimeout(() => {
		waiting.delete(key);
		const photo = find();
		if (photo?.personId === personId) return; // their own photo
		const reaction = photo?.reactions.find((r) => r.person_id === personId);
		if (!photo || !reaction || photo.personId === null) return;
		void deliver(getPushSubscriptionsOf(photo.personId), `reaction-${key}`, (nl) => ({
			title: nl ? `${reaction.name} reageert met ${reaction.emoji}` : `${reaction.name} reacted with ${reaction.emoji}`,
			body: photo.url === '/feed' ? (nl ? 'Op jouw foto in de feed.' : 'To your photo in the feed.') : nl ? 'Op jouw foto in het album.' : 'To your photo in the album.'
		}), photo.url).catch((e) => console.error('Push failed:', (e as Error).message));
	}, REACTION_DELAY_MS).unref();
}

export const announceReaction = (entryId: number, personId: number) => announceReactionTo(String(entryId), personId, () => entryPhoto(entryId));
export const announceSetReaction = (photo: SetPhoto, personId: number) => announceReactionTo(`set-${photo.id}`, personId, () => setPhoto(photo));

/** Tells who posted the photo, and everybody who already said something about it. */
function announceReplyTo(replyId: number, find: () => Photo | undefined): void {
	setTimeout(() => {
		const photo = find();
		const reply = photo?.replies.find((r) => r.id === replyId);
		if (!photo || !reply) return; // taken back
		const listeners = new Set(photo.replies.map((r) => r.person_id));
		if (photo.personId !== null) listeners.add(photo.personId);
		listeners.delete(reply.person_id);
		for (const personId of listeners) {
			const own = personId === photo.personId;
			const whose = photo.personName;
			void deliver(getPushSubscriptionsOf(personId), `reply-${photo.key}-${replyId}`, (nl) => ({
				title: own
					? nl ? `${reply.name} bij jouw foto` : `${reply.name} on your photo`
					: nl ? `${reply.name} bij ${whose ? `de foto van ${whose}` : 'een foto'}` : `${reply.name} on ${whose ? `${whose}’s` : 'a'} photo`,
				body: reply.text
			}), photo.url).catch((e) => console.error('Push failed:', (e as Error).message));
		}
	}, REPLY_DELAY_MS).unref();
}

export const announceReply = (entryId: number, replyId: number) => announceReplyTo(replyId, () => entryPhoto(entryId));
export const announceSetReply = (photo: SetPhoto, replyId: number) => announceReplyTo(replyId, () => setPhoto(photo));

/** Tells somebody that the group voted their entry out, unless votes were taken back in the meantime. */
export function announceVotedOut(entryId: number): void {
	setTimeout(() => {
		const entry = getFeedEntry(entryId);
		if (entry?.proof_status !== 'rejected') return;
		void deliver(getPushSubscriptionsOf(entry.person_id), `vote-${entryId}`, (nl) => ({
			title: nl ? 'De groep keurt een log van je af' : 'The group voted out one of your entries',
			body: nl ? 'Hij telt niet meer mee. Bekijk hem in het album.' : 'It no longer counts. See it in the album.'
		}), '/album').catch((e) => console.error('Push failed:', (e as Error).message));
	}, DELAY_MS).unref();
}

const SET_DELAY_MS = 60_000;
const adding = new Map<string, { count: number; timer: NodeJS.Timeout }>();

/** Photos of a set come in one by one. One notification, a minute after the last. */
export function announceSetPhoto(setId: number, personId: number | null): void {
	const key = `${setId}-${personId}`;
	const count = (adding.get(key)?.count ?? 0) + 1;
	clearTimeout(adding.get(key)?.timer);
	const timer = setTimeout(() => {
		adding.delete(key);
		const set = getPhotoSet(setId);
		if (!set) return; // deleted in the meantime
		const name = personId === null ? null : getAllPeople().find((p) => p.id === personId)?.name;
		void deliver(getPushSubscriptions(personId), `set-${key}`, (nl) => ({
			title: set.title,
			body: nl
				? `${count} ${count === 1 ? 'nieuwe foto' : 'nieuwe foto’s'} in het album${name ? ` van ${name}` : ''}.`
				: `${count} new ${count === 1 ? 'photo' : 'photos'} in the album${name ? ` from ${name}` : ''}.`
		}), '/album').catch((e) => console.error('Push failed:', (e as Error).message));
	}, SET_DELAY_MS).unref();
	adding.set(key, { count, timer });
}

export async function deliver(subscriptions: PushSubscriptionRow[], tag: string, text: (nl: boolean) => { title: string; body: string }, url = '/feed'): Promise<void> {
	const origin = process.env.ORIGIN ?? '';
	const { publicKey, privateKey } = vapidKeys();
	// At night it is there when you wake up, without a sound
	const hour = new Date().getHours();
	const silent = hour >= 22 || hour < 8;
	const vapidDetails = { subject: origin.startsWith('https://') ? origin : 'mailto:noreply@example.com', publicKey, privateKey };
	await Promise.all(
		subscriptions.map(async (sub) => {
			try {
				await sendNotification(
					{ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
					JSON.stringify({ ...text(sub.locale !== 'en'), tag, url, silent }),
					{ vapidDetails, TTL: 12 * 3600, timeout: 10_000 }
				);
			} catch (e) {
				const status = (e as { statusCode?: number }).statusCode;
				if (status === 404 || status === 410) removePushSubscription(sub.endpoint); // switched off on that phone
				else console.error('Push not delivered:', status ?? (e as Error).message);
			}
		})
	);
}
