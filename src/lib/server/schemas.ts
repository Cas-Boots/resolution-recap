import * as v from 'valibot';
import { MAX_GOAL } from '#lib/seasonRules.ts';
import { MAX_CAPTION, MAX_PHOTOS, MAX_REPLY, MAX_SET_TEXT, MAX_SET_TITLE, REACTIONS } from '#lib/feed.ts';
import { MAX_TIMES, parseGameName } from '#lib/boardGames.ts';
import { decodePhoto } from '#lib/server/photos.ts';
import type { ImportData } from '#lib/server/db/index.ts';

export const Id = v.pipe(v.number(), v.integer());
/** A number in a URL */
const NumberText = v.pipe(v.string(), v.regex(/^\d{1,9}$/, 'Must be a number'), v.transform(Number));
const Day = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD'), v.check(isExistingDay, 'No such day'));
/** Base64, as the phone sends it; the handler gets the bytes */
const Photo = v.pipe(
	v.string(),
	v.transform(decodePhoto),
	v.check((bytes) => bytes !== null, 'Photo must be a JPEG of at most 350 KB'),
	v.transform((bytes) => bytes!)
);
const Name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100));

function isExistingDay(date: string): boolean {
	return !isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
}

export const EntryCreateSchema = v.object({
	personId: Id,
	metricId: Id,
	entryDate: Day,
	notes: v.optional(v.string()),
	tags: v.optional(v.union([v.string(), v.array(v.string())])),
	/** `photo` is what older versions of the app send */
	photo: v.optional(Photo),
	photos: v.optional(v.pipe(v.array(Photo), v.maxLength(MAX_PHOTOS))),
	/** Made by the phone; the same one again means that it is the same entry */
	clientId: v.optional(v.pipe(v.string(), v.uuid())),
	/** Text on the photo in the feed */
	caption: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(MAX_CAPTION)))
});

export const EntryUpdateSchema = v.object({
	id: Id,
	personId: Id,
	metricId: Id,
	entryDate: Day,
	tags: v.optional(v.union([v.string(), v.array(v.string())]))
});

const DeleteAction = v.optional(v.literal('undelete'));
/** One `id` or several `ids`; the handler always gets `ids` */
export const EntryDeleteSchema = v.union([
	v.object({ ids: v.pipe(v.array(Id), v.minLength(1)), action: DeleteAction }),
	v.pipe(v.object({ id: Id, action: DeleteAction }), v.transform(({ id, action }) => ({ ids: [id], action })))
]);

export const EntriesQuery = v.object({
	seasonId: v.optional(NumberText),
	personId: v.optional(NumberText),
	limit: v.optional(NumberText, '20'),
	includeDeleted: v.optional(v.string())
});

export const DuplicateQuery = v.object({ personId: NumberText, metricId: NumberText, entryDate: Day });

export const PhotoSchema = v.object({ photo: Photo });

export const PersonCreateSchema = v.object({
	name: Name,
	emoji: v.optional(v.string())
});

export const PersonUpdateSchema = v.object({
	id: Id,
	name: Name,
	isActive: v.optional(v.boolean()),
	emoji: v.optional(v.string())
});

export const PersonIdSchema = v.object({ personId: Id });

export const JoinSchema = v.object({ token: v.string(), personId: Id });

export const SeasonCreateSchema = v.object({ year: v.pipe(v.number(), v.integer(), v.minValue(2000), v.maxValue(2100)), name: Name });

export const SeasonIdSchema = v.object({ id: Id });

export const MetricCreateSchema = v.object({
	name: Name,
	emoji: v.optional(v.string()),
	name_nl: v.optional(v.string())
});

export const MetricUpdateSchema = v.object({
	id: Id,
	name: Name,
	isActive: v.optional(v.boolean()),
	emoji: v.optional(v.string()),
	name_nl: v.optional(v.string())
});

export const ReservePinSchema = v.object({
	newPin: v.pipe(v.string(), v.minLength(4))
});

export const ManagerSchema = v.object({ personId: Id, isManager: v.boolean() });

export const GoalCreateSchema = v.object({
	/** Otherwise the season being viewed */
	seasonId: v.optional(Id),
	personId: Id,
	metricId: Id,
	target: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_GOAL))
});

export const GoalDeleteQuery = v.object({ personId: NumberText, metricId: NumberText });

export const PushSubscriptionSchema = v.object({
	endpoint: v.pipe(v.string(), v.maxLength(1000)),
	keys: v.object({
		p256dh: v.pipe(v.string(), v.regex(/^[\w-]{80,100}=*$/)),
		auth: v.pipe(v.string(), v.regex(/^[\w-]{20,30}=*$/))
	})
});

export const PhotoSetSchema = v.object({
	title: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(MAX_SET_TITLE)),
	text: v.pipe(v.string(), v.trim(), v.maxLength(MAX_SET_TEXT)),
	takenOn: Day
});

export const SetPhotoSchema = v.object({ photo: Photo, clientId: v.pipe(v.string(), v.uuid()) });

/** What you can say about a photo, in the feed and in a set */
export const ReactionSchema = v.object({ emoji: v.nullable(v.picklist(REACTIONS)) });
export const ReplySchema = v.object({ text: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(MAX_REPLY)) });
export const ReplyDeleteSchema = v.object({ replyId: Id });

export const PushEndpointSchema = v.object({ endpoint: v.string() });

export const PushChoicesSchema = v.object({ endpoint: v.string(), photos: v.boolean(), reminders: v.boolean() });

export const SportReviewSchema = v.variant('action', [
	v.object({
		action: v.literal('approve'),
		id: Id,
		name: v.string(),
		emoji: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(12))
	}),
	v.object({ action: v.literal('merge'), id: Id, into: v.string() })
]);

export const CountryDeleteQuery = v.object({ personId: NumberText, countryCode: v.pipe(v.string(), v.length(2)) });

export const CountryCreateSchema = v.object({
	personId: Id,
	countryCode: v.pipe(v.string(), v.length(2)),
	countryName: Name
});

const GameName = v.pipe(v.string(), v.transform(parseGameName), v.string());
const PlayFields = {
	date: Day,
	people: v.pipe(v.array(Id), v.minLength(1), v.maxLength(100))
};
const PlayedGame = v.object({ name: GameName, times: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_TIMES)) });

const MessageKey = v.pipe(v.string(), v.regex(/^[0-9a-z]{1,12}$/));

export const BoardGameSchema = v.variant('action', [
	v.object({ action: v.literal('add'), ...PlayFields, games: v.pipe(v.array(PlayedGame), v.minLength(1), v.maxLength(50)), message: MessageKey }),
	v.object({ action: v.literal('update'), id: Id, ...PlayFields, game: PlayedGame }),
	v.object({ action: v.picklist(['delete', 'restore']), ids: v.pipe(v.array(Id), v.minLength(1), v.maxLength(50)) }),
	v.object({ action: v.literal('message'), key: MessageKey, done: v.boolean() }),
	v.object({ action: v.literal('distinct'), a: Id, b: Id }),
	v.object({ action: v.literal('rename'), id: Id, name: GameName }),
	v.object({ action: v.literal('merge'), id: Id, into: Id })
]);

export const TelemetrySchema = v.object({
	source: v.fallback(
		v.picklist(['manual-refresh', 'keyboard-refresh', 'pull-to-refresh', 'post-entry', 'undo-entry', 'manual-sync', 'reconnect-auto', 'server-recovered', 'period-change', 'secondary-hydration', 'post-refresh-secondary', 'unknown']),
		'unknown'
	),
	durationMs: v.fallback(v.pipe(v.number(), v.minValue(0), v.transform(Math.round)), -1),
	success: v.boolean(),
	period: v.optional(v.picklist(['today', 'week', 'month', 'all']), 'all'),
	online: v.optional(v.boolean(), true),
	pendingOfflineCount: v.fallback(v.pipe(v.number(), v.minValue(0), v.transform(Math.round)), 0),
	timestamp: v.optional(v.pipe(v.string(), v.isoTimestamp()), () => new Date().toISOString())
});

export const ImportQuery = v.object({ mode: v.fallback(v.picklist(['merge', 'replace']), 'merge') });

/** Only the shape; importAllData() reports every row that does not fit. */
export const ImportSchema = v.custom<ImportData>(
	(data) => typeof data === 'object' && data !== null && Object.values(data).every((rows) => typeof rows !== 'object' || rows === null || Array.isArray(rows)),
	'Not a backup'
);
