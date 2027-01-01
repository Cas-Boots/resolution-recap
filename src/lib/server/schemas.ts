import * as v from 'valibot';
import { MAX_GOAL } from '$lib/seasonRules';
import { MAX_CAPTION, MAX_PHOTOS, MAX_SET_TEXT, MAX_SET_TITLE } from '$lib/feed';
import { MAX_TIMES, parseGameName } from '$lib/boardGames';

export const EntryCreateSchema = v.object({
	personId: v.pipe(v.number(), v.integer()),
	metricId: v.pipe(v.number(), v.integer()),
	entryDate: v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'entryDate must be YYYY-MM-DD')),
	notes: v.optional(v.string()),
	tags: v.optional(v.union([v.string(), v.array(v.string())])),
	/** Base64 JPEGs; `photo` is what older versions of the app send */
	photo: v.optional(v.string()),
	photos: v.optional(v.pipe(v.array(v.string()), v.maxLength(MAX_PHOTOS))),
	/** Made by the phone; the same one again means that it is the same entry */
	clientId: v.optional(v.pipe(v.string(), v.uuid())),
	/** Text on the photo in the feed */
	caption: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(MAX_CAPTION)))
});

export const EntryUpdateSchema = v.object({
	id: v.pipe(v.number(), v.integer()),
	personId: v.pipe(v.number(), v.integer()),
	metricId: v.pipe(v.number(), v.integer()),
	entryDate: v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'entryDate must be YYYY-MM-DD')),
	tags: v.optional(v.union([v.string(), v.array(v.string())]))
});

export const EntryDeleteSchema = v.object({
	id: v.optional(v.pipe(v.number(), v.integer())),
	ids: v.optional(v.array(v.pipe(v.number(), v.integer()))),
	action: v.optional(v.string())
});

export const PersonCreateSchema = v.object({
	name: v.pipe(v.string(), v.minLength(1)),
	emoji: v.optional(v.string())
});

export const PersonUpdateSchema = v.object({
	id: v.pipe(v.number(), v.integer()),
	name: v.pipe(v.string(), v.minLength(1)),
	isActive: v.optional(v.boolean()),
	emoji: v.optional(v.string())
});

export const MetricCreateSchema = v.object({
	name: v.pipe(v.string(), v.minLength(1)),
	emoji: v.optional(v.string()),
	name_nl: v.optional(v.string())
});

export const MetricUpdateSchema = v.object({
	id: v.pipe(v.number(), v.integer()),
	name: v.pipe(v.string(), v.minLength(1)),
	isActive: v.optional(v.boolean()),
	emoji: v.optional(v.string()),
	name_nl: v.optional(v.string())
});

export const PinChangeSchema = v.object({
	type: v.picklist(['tracker', 'admin']),
	newPin: v.pipe(v.string(), v.minLength(4))
});

export const GoalCreateSchema = v.object({
	personId: v.pipe(v.number(), v.integer()),
	metricId: v.pipe(v.number(), v.integer()),
	target: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_GOAL))
});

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
	takenOn: v.pipe(v.string(), v.isoDate())
});

export const SetPhotoSchema = v.object({ photo: v.string(), clientId: v.pipe(v.string(), v.uuid()) });

export const PushChoicesSchema = v.object({ endpoint: v.string(), photos: v.boolean(), reminders: v.boolean() });

export const SportReviewSchema = v.variant('action', [
	v.object({
		action: v.literal('approve'),
		id: v.pipe(v.number(), v.integer()),
		name: v.string(),
		emoji: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(12))
	}),
	v.object({ action: v.literal('merge'), id: v.pipe(v.number(), v.integer()), into: v.string() })
]);

export const CountryCreateSchema = v.object({
	personId: v.pipe(v.number(), v.integer()),
	countryCode: v.pipe(v.string(), v.length(2)),
	countryName: v.pipe(v.string(), v.minLength(1))
});

const Id = v.pipe(v.number(), v.integer());
const GameName = v.pipe(v.string(), v.transform(parseGameName), v.string());
const PlayFields = {
	date: v.pipe(v.string(), v.isoDate(), v.check((date) => !isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date), 'No such day')),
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
