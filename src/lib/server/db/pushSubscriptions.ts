import { db } from './connection';

export interface PushSubscriptionRow {
	endpoint: string;
	p256dh: string;
	auth: string;
	locale: string;
}

/** One per phone or browser. Whoever logs in there last gets the notifications. */
export function savePushSubscription(sub: PushSubscriptionRow, personId?: number): void {
	db.prepare(`
		INSERT INTO push_subscriptions (endpoint, person_id, p256dh, auth, locale) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(endpoint) DO UPDATE SET person_id = excluded.person_id, p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale
	`).run(sub.endpoint, personId ?? null, sub.p256dh, sub.auth, sub.locale);
}

export interface PushChoices {
	photos: boolean;
	reminders: boolean;
}

export function getPushChoices(endpoint: string): PushChoices | undefined {
	const row = db.prepare('SELECT photos, reminders FROM push_subscriptions WHERE endpoint = ?').get(endpoint) as { photos: number; reminders: number } | undefined;
	return row && { photos: !!row.photos, reminders: !!row.reminders };
}

export function setPushChoices(endpoint: string, choices: PushChoices): boolean {
	return db.prepare('UPDATE push_subscriptions SET photos = ?, reminders = ? WHERE endpoint = ?').run(Number(choices.photos), Number(choices.reminders), endpoint).changes > 0;
}

export function getReminderSubscriptions(personId: number): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE person_id = ? AND reminders = 1').all(personId) as PushSubscriptionRow[];
}

/** False when this one was sent before, or when this person already got another one today. */
export function claimReminder(personId: number, key: string, today: string): boolean {
	return db.transaction(() => {
		if (db.prepare('SELECT 1 FROM reminders_sent WHERE person_id = ? AND (key = ? OR sent_on = ?)').get(personId, key, today)) return false;
		db.prepare('INSERT INTO reminders_sent (person_id, key, sent_on) VALUES (?, ?, ?)').run(personId, key, today);
		return true;
	})();
}

export function removePushSubscription(endpoint: string): void {
	db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
}

export function getPushSubscriptionsOf(personId: number): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE person_id = ?').all(personId) as PushSubscriptionRow[];
}

/** Who wants to hear about new photos, except the person it is about */
export function getPushSubscriptions(exceptPersonId: number | null): PushSubscriptionRow[] {
	return db.prepare('SELECT endpoint, p256dh, auth, locale FROM push_subscriptions WHERE photos = 1 AND person_id IS NOT ?').all(exceptPersonId) as PushSubscriptionRow[];
}

/** Who hears about new photos on at least one phone */
export function getPersonIdsWithPush(): number[] {
	return db.prepare('SELECT DISTINCT person_id FROM push_subscriptions WHERE photos = 1 AND person_id IS NOT NULL').pluck().all() as number[];
}
