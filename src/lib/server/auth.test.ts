import { describe, expect, it } from 'vitest';
import { addSession, signSessions, verifySessions, type Session } from './auth';

const self: Session = { person: 3, fingerprint: 'a1' };
const key: Session = { key: 'tracker', fingerprint: 'b2' };

describe('logins of one device', () => {
	it('reads back what it signed', () => {
		expect(verifySessions(signSessions([self, key]))).toEqual([self, key]);
	});
	it('has at most one person and one reserve key', () => {
		const other = { ...self, person: 4 };
		expect(addSession([key, self], other)).toEqual([key, other]);
		expect(addSession([self, key], { key: 'admin', fingerprint: 'c3' })).toEqual([self, { key: 'admin', fingerprint: 'c3' }]);
	});
	it('drops a login that was tampered with', () => {
		const [a, b] = signSessions([self, key]).split('|');
		expect(verifySessions(`${a}|${b.replace('tracker', 'admin')}`)).toEqual([self]);
		expect(verifySessions(a.replace('participant:3', 'participant:4'))).toEqual([]);
		expect(verifySessions(undefined)).toEqual([]);
	});
});
