import * as v from 'valibot';
import { MAX_GOAL } from '$lib/seasonRules';
import { MAX_CAPTION, MAX_PHOTOS } from '$lib/feed';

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
