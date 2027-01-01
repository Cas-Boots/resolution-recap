import { describe, expect, it } from 'vitest';
import { sessionForPage, signSessions, useSession, verifySessions, type Session } from './auth';

const self: Session = { role: 'participant', personId: 3, pinFingerprint: 'a1' };
const tracker: Session = { role: 'tracker', pinFingerprint: 'b2' };

describe('logins of one device', () => {
	it('keeps the order, so the first stays in use', () => {
		expect(verifySessions(signSessions([self, tracker]))).toEqual([self, tracker]);
		expect(verifySessions(signSessions(useSession([self, tracker], tracker)))).toEqual([tracker, self]);
	});
	it('has one login per role', () => {
		const other = { ...self, personId: 4 };
		expect(useSession([tracker, self], other)).toEqual([other, tracker]);
	});
	it('drops a login that was tampered with', () => {
		const [a, b] = signSessions([self, tracker]).split('|');
		expect(verifySessions(`${a}|${b.replace('tracker', 'admin')}`)).toEqual([self]);
		expect(verifySessions(undefined)).toEqual([]);
	});
});

describe('the login a page belongs to', () => {
	const admin: Session = { role: 'admin', pinFingerprint: 'c3' };
	const open = (url: string, sessions: Session[]) => {
		const { pathname, searchParams } = new URL(url, 'https://recap.test');
		return sessionForPage(pathname, searchParams, sessions)?.role;
	};
	it('opens the app as yourself, whatever was used last', () => {
		for (const url of ['/', '/log?camera', '/feed', '/stand', '/album']) expect(open(url, [admin, tracker, self])).toBe('participant');
	});
	it('opens managing pages as tracker or admin', () => {
		for (const url of ['/?tracker', '/feed?tracker', '/settings', '/person/3']) expect(open(url, [self, admin, tracker])).toBe('tracker');
		expect(open('/admin/sports', [self, tracker, admin])).toBe('admin');
	});
	it('never gives a login that the device does not have', () => {
		expect(open('/admin', [self])).toBe('participant');
		expect(open('/settings', [self])).toBe('participant');
		expect(open('/', [tracker, admin])).toBe('tracker');
		expect(open('/admin', [])).toBeUndefined();
	});
});
