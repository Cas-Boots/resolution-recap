import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { db } from './connection';
import { getAllPeople, setManager } from './people';
import { checkPin, hashPin } from './pinHash';
import { getSetting, setSetting } from './settings';
import type { Person } from './types';
import type { ReserveKey } from '../auth';

const RESERVE_KEYS: ReserveKey[] = ['tracker', 'admin'];

/** The reserve PIN: manages the group without being somebody in it. */
export function findReserveKey(pin: string): ReserveKey | undefined {
	return RESERVE_KEYS.find((key) => {
		const stored = getSetting(`${key}_pin`);
		return stored !== null && checkPin(pin, stored);
	});
}

/** The PIN alone decides who logs in, so nobody else may have it. Replaces both of the old ones. */
export function changeReservePin(newPin: string): boolean {
	if (findPersonByPin(newPin)) return false;
	db.transaction(() => {
		setSetting('admin_pin', hashPin(newPin));
		db.prepare(`DELETE FROM settings WHERE key = 'tracker_pin'`).run();
	})();
	return true;
}

// One PIN per person, stored hashed in settings so they never end up in people exports
const personPinKey = (personId: number) => `person_pin:${personId}`;

export function findPersonByPin(pin: string): Person | undefined {
	return getAllPeople().find((person) => {
		const stored = getSetting(personPinKey(person.id));
		return stored !== null && checkPin(pin, stored);
	});
}

export function getPersonIdsWithPin(): number[] {
	const rows = db.prepare(`SELECT key FROM settings WHERE key LIKE 'person_pin:%'`).all() as { key: string }[];
	return rows.map((row) => Number(row.key.split(':')[1]));
}

/** Creates a new PIN (replacing the old one) and returns it; only the hash is kept. */
export function generatePersonPin(personId: number): string {
	let pin: string;
	do {
		pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
	} while (findReserveKey(pin) || findPersonByPin(pin));
	removePushSubscriptionsOf(personId);
	setSetting(personPinKey(personId), hashPin(pin));
	return pin;
}

/** Sets a PIN the person chose. Returns false if someone already logs in with it. */
export function setPersonPin(personId: number, pin: string): boolean {
	const owner = findPersonByPin(pin);
	if (findReserveKey(pin) || (owner && owner.id !== personId)) return false;
	setSetting(personPinKey(personId), hashPin(pin));
	return true;
}

// The old login ends, so its phones should not keep getting photos either
function removePushSubscriptionsOf(personId: number): void {
	db.prepare('DELETE FROM push_subscriptions WHERE person_id = ?').run(personId);
}

export function removePersonPin(personId: number): void {
	db.transaction(() => {
		removePushSubscriptionsOf(personId);
		db.prepare('DELETE FROM settings WHERE key = ?').run(personPinKey(personId));
		setManager(personId, false);
	})();
}

// Invite link: one secret link for the whole group. Whoever has it can claim a person who has no PIN yet.
export function getInviteToken(): string | null {
	return getSetting('invite_token');
}

/** Makes a new link; the previous one stops working. */
export function createInviteToken(): string {
	const token = randomBytes(12).toString('base64url');
	setSetting('invite_token', token);
	return token;
}

export function removeInviteToken(): void {
	db.prepare(`DELETE FROM settings WHERE key = 'invite_token'`).run();
}

export function isInviteToken(token: unknown): boolean {
	const stored = getInviteToken();
	if (!stored || typeof token !== 'string') return false;
	const a = Buffer.from(token);
	const b = Buffer.from(stored);
	return a.length === b.length && timingSafeEqual(a, b);
}

const fingerprint = (stored: string | null) => (stored ? createHash('sha256').update(stored).digest('hex').slice(0, 16) : null);

export const getReserveKeyFingerprint = (key: ReserveKey) => fingerprint(getSetting(`${key}_pin`));

/** Changes whenever the PIN does, so sessions signed with it end when the PIN is replaced or the person deactivated. */
export function getPersonPinFingerprint(personId: number): string | null {
	const active = db.prepare('SELECT 1 FROM people WHERE id = ? AND is_active = 1').get(personId);
	const stored = active ? getSetting(personPinKey(personId)) : null;
	return fingerprint(stored);
}
