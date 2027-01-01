import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import type { Role } from '$lib/seasonRules';

function getSecret(): string {
	const secret = env.AUTH_SECRET;
	if (process.env.NODE_ENV === 'production') {
		if (!secret) throw new Error('AUTH_SECRET env var must be set in production');
		if (secret.length < 32) throw new Error('AUTH_SECRET must be at least 32 characters');
	}
	return secret || 'dev-only-insecure-placeholder';
}

export const AUTH_COOKIE = 'auth_role';

// 'lax' (not 'strict') so the cookie is still sent when the app is opened from a
// link in another app (WhatsApp, mail, home-screen shortcut on some platforms).
// With 'strict' those visits arrived without a cookie and looked logged out.
export function authCookieOptions() {
	return {
		path: '/',
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax' as const,
		maxAge: 60 * 60 * 24 * 365 // 1 year, refreshed on every visit (sliding)
	};
}

export interface Session {
	role: Role;
	personId?: number;
	/** A session is only valid while this matches the current PIN: a new PIN logs out every device. */
	pinFingerprint: string;
}

function sign(payload: string): string {
	const mac = createHmac('sha256', getSecret()).update(payload).digest('base64url');
	return `${payload}.${mac}`;
}

export function signRole(role: 'tracker' | 'admin', pinFingerprint: string): string {
	return sign(`${role}:${pinFingerprint}`);
}

export function signParticipant(personId: number, pinFingerprint: string): string {
	return sign(`participant:${personId}:${pinFingerprint}`);
}

/** Checks the signature only; the caller must still compare the pinFingerprint. */
export function verifySession(cookieValue: string | undefined): Session | undefined {
	if (!cookieValue) return undefined;
	const dotIdx = cookieValue.lastIndexOf('.');
	if (dotIdx < 0) return undefined;
	const payload = cookieValue.slice(0, dotIdx);
	const mac = cookieValue.slice(dotIdx + 1);
	const expectedMac = createHmac('sha256', getSecret()).update(payload).digest('base64url');
	if (mac.length !== expectedMac.length) return undefined;
	try {
		if (!timingSafeEqual(Buffer.from(mac), Buffer.from(expectedMac))) return undefined;
	} catch {
		return undefined;
	}
	const manager = /^(tracker|admin):([0-9a-f]+)$/.exec(payload);
	if (manager) return { role: manager[1] as 'tracker' | 'admin', pinFingerprint: manager[2] };
	const participant = /^participant:(\d+):([0-9a-f]+)$/.exec(payload);
	if (!participant) return undefined;
	return { role: 'participant', personId: Number(participant[1]), pinFingerprint: participant[2] };
}

// Require one of the given roles; throws 401 (unauthenticated) or 403 (wrong role)
export function requireRole(
	locals: { role?: Role },
	...roles: Role[]
): void {
	if (!roles.some(r => r === locals.role)) {
		if (!locals.role) throw error(401, 'Authentication required');
		throw error(403, 'Forbidden');
	}
}

// In-memory rate limiter for PIN auth (5 attempts per 15 min per IP)
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export function checkAuthRateLimit(ip: string): boolean {
	const now = Date.now();
	const entry = authAttempts.get(ip);
	if (!entry || entry.resetAt <= now) {
		authAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
		return true;
	}
	if (entry.count >= MAX_ATTEMPTS) return false;
	entry.count++;
	return true;
}

export function resetAuthRateLimit(ip: string): void {
	authAttempts.delete(ip);
}
