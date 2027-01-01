import { describe, expect, it } from 'vitest';
import { signSessions, useSession, verifySessions, type Session } from './auth';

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
