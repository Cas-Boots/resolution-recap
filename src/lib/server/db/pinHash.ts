import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

// PIN hashing helpers (scrypt — zero extra dependencies)
export function hashPin(pin: string): string {
	const salt = randomBytes(16).toString('hex');
	const hash = scryptSync(pin, salt, 32);
	return `${salt}:${hash.toString('hex')}`;
}

export function isHashedPin(stored: string): boolean {
	// format: 32 hex chars (salt) + ':' + 64 hex chars (hash)
	return /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(stored);
}

export function checkPin(pin: string, stored: string): boolean {
	if (isHashedPin(stored)) {
		const salt = stored.slice(0, 32);
		const expected = Buffer.from(stored.slice(33), 'hex');
		const actual = scryptSync(pin, salt, 32) as Buffer;
		return timingSafeEqual(actual, expected);
	}
	// Legacy plaintext — constant-time compare, will be upgraded on success
	if (pin.length !== stored.length) return false;
	return timingSafeEqual(Buffer.from(pin), Buffer.from(stored));
}
