import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { db } from './connection';
import { getAllPeople } from './people';
import { checkPin, hashPin, isHashedPin } from './pinHash';
import { getSetting, setSetting } from './settings';
import type { Person } from './types';

// PIN management functions
export function validatePin(pin: string): 'tracker' | 'admin' | null {
	const trackerPin = getSetting('tracker_pin');
	const adminPin = getSetting('admin_pin');

	if (trackerPin && checkPin(pin, trackerPin)) {
		// Upgrade plaintext to hash on first successful login
		if (!isHashedPin(trackerPin)) setSetting('tracker_pin', hashPin(pin));
		return 'tracker';
	}
	if (adminPin && checkPin(pin, adminPin)) {
		if (!isHashedPin(adminPin)) setSetting('admin_pin', hashPin(pin));
		return 'admin';
	}
	return null;
}

// Participant PINs: one per person, stored hashed in settings so they never end up in people exports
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
	} while (validatePin(pin) || findPersonByPin(pin));
	removePushSubscriptionsOf(personId);
	setSetting(personPinKey(personId), hashPin(pin));
	return pin;
}

/** Sets a PIN the person chose. Returns false if someone already logs in with it. */
export function setPersonPin(personId: number, pin: string): boolean {
	const owner = findPersonByPin(pin);
	if (validatePin(pin) || (owner && owner.id !== personId)) return false;
	setSetting(personPinKey(personId), hashPin(pin));
	return true;
}

// The old login ends, so its phones should not keep getting photos either
function removePushSubscriptionsOf(personId: number): void {
	db.prepare('DELETE FROM push_subscriptions WHERE person_id = ?').run(personId);
}

export function removePersonPin(personId: number): void {
	removePushSubscriptionsOf(personId);
	db.prepare('DELETE FROM settings WHERE key = ?').run(personPinKey(personId));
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

/** The same for the tracker and the admin */
export function getRolePinFingerprint(role: 'tracker' | 'admin'): string | null {
	return fingerprint(getSetting(`${role}_pin`));
}

/** Changes whenever the PIN does, so sessions signed with it end when the PIN is replaced or the person deactivated. */
export function getPersonPinFingerprint(personId: number): string | null {
	const active = db.prepare('SELECT 1 FROM people WHERE id = ? AND is_active = 1').get(personId);
	const stored = active ? getSetting(personPinKey(personId)) : null;
	return fingerprint(stored);
}

export function changeTrackerPin(newPin: string): { success: boolean; error?: string } {
	if (!newPin || newPin.length < 4) {
		return { success: false, error: 'PIN must be at least 4 characters' };
	}

	const adminPin = getSetting('admin_pin');
	if (adminPin && checkPin(newPin, adminPin)) {
		return { success: false, error: 'Tracker PIN cannot be the same as Admin PIN' };
	}
	if (findPersonByPin(newPin)) {
		return { success: false, error: 'This PIN is already in use' };
	}

	setSetting('tracker_pin', hashPin(newPin));
	return { success: true };
}

export function changeAdminPin(newPin: string): { success: boolean; error?: string } {
	if (!newPin || newPin.length < 4) {
		return { success: false, error: 'PIN must be at least 4 characters' };
	}

	const trackerPin = getSetting('tracker_pin');
	if (trackerPin && checkPin(newPin, trackerPin)) {
		return { success: false, error: 'Admin PIN cannot be the same as Tracker PIN' };
	}
	if (findPersonByPin(newPin)) {
		return { success: false, error: 'This PIN is already in use' };
	}

	setSetting('admin_pin', hashPin(newPin));
	return { success: true };
}
