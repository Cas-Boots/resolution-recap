import { createHmac, timingSafeEqual } from 'node:crypto';
import { AUTH_SECRET } from '$app/env/private';
import { error, type Cookies } from '@sveltejs/kit';

function getSecret(): string {
	const secret = AUTH_SECRET;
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

/**
 * A login of this device. Somebody logs in as a person; who manages the group is a person with
 * `is_manager`. The reserve PIN (`key`) manages the group without being anybody: for the first time, and
 * for when nobody else can get in. There were two of those, from when managing was split over two roles.
 */
export type Session = { person: number; fingerprint: string } | { key: ReserveKey; fingerprint: string };
export type ReserveKey = 'tracker' | 'admin';

function sign(payload: string): string {
	const mac = createHmac('sha256', getSecret()).update(payload).digest('base64url');
	return `${payload}.${mac}`;
}

// A device has at most one person and one reserve key. The notation is older than these names.
const SEPARATOR = '|';

export function signSessions(sessions: Session[]): string {
	return sessions.map((s) => sign('person' in s ? `participant:${s.person}:${s.fingerprint}` : `${s.key}:${s.fingerprint}`)).join(SEPARATOR);
}

/** Checks the signatures only; the caller must still compare each fingerprint with the current PIN. */
export function verifySessions(cookieValue: string | undefined): Session[] {
	return (cookieValue ?? '').split(SEPARATOR).flatMap((value) => verifySession(value) ?? []);
}

function verifySession(cookieValue: string): Session | undefined {
	const dot = cookieValue.lastIndexOf('.');
	if (dot < 0) return undefined;
	const payload = cookieValue.slice(0, dot);
	const given = Buffer.from(cookieValue);
	const expected = Buffer.from(sign(payload));
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
	const key = /^(tracker|admin):([0-9a-f]+)$/.exec(payload);
	if (key) return { key: key[1] as ReserveKey, fingerprint: key[2] };
	const person = /^participant:(\d+):([0-9a-f]+)$/.exec(payload);
	return person ? { person: Number(person[1]), fingerprint: person[2] } : undefined;
}

/** Adds a login to those of this device; it takes the place of one of the same kind. */
export function addSession(sessions: Session[], session: Session): Session[] {
	return [...sessions.filter((s) => 'person' in s !== 'person' in session), session];
}

export function logIn(cookies: Cookies, sessions: Session[], session: Session): void {
	cookies.set(AUTH_COOKIE, signSessions(addSession(sessions, session)), authCookieOptions());
}

// For pages. Endpoints say with `allow` who may call them, see endpoint.ts
function requireThat(allowed: boolean, { personId, isManager }: App.Locals): void {
	if (allowed) return;
	if (personId === undefined && !isManager) error(401, 'Authentication required');
	error(403, 'Forbidden');
}

/** Everybody in the group, and who manages it */
export const requireLogin = (locals: App.Locals) => requireThat(locals.personId !== undefined || locals.isManager, locals);

export const requireManager = (locals: App.Locals) => requireThat(locals.isManager, locals);

// In-memory rate limiter for PIN auth (5 attempts per 15 min per IP)
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export function checkAuthRateLimit(ip: string): boolean {
	const now = Date.now();
	for (const [key, { resetAt }] of authAttempts) if (resetAt <= now) authAttempts.delete(key);
	const entry = authAttempts.get(ip);
	if (!entry) {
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
