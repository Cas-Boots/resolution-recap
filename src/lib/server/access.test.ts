import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Access, Endpoint } from './endpoint';

process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'recap-')), 'test.db');
const db = await import('./db');
const { mayOpen } = await import('./sessions');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const files = import.meta.glob<Record<string, unknown>>('../../routes/api/**/+server.ts', { eager: true });
const endpoints = Object.entries(files).flatMap(([file, exports]) => {
	const route = file.replace(/^.*\/routes\/api|\/\+server\.ts$/g, '');
	return Object.entries(exports)
		.filter(([name]) => METHODS.includes(name))
		.map(([method, handler]) => ({ name: `${method} ${route}`, route, handler: handler as Endpoint }));
});
const names = (who: (allow: Access) => boolean) =>
	endpoints
		.filter(({ handler }) => who(handler.allow))
		.map(({ name }) => name)
		.sort();

describe('who may call an endpoint', () => {
	it('is always said, with endpoint()', () => {
		expect(endpoints.length).toBeGreaterThan(40);
		expect(endpoints.filter(({ handler }) => !handler.allow).map(({ name }) => name)).toEqual([]);
	});

	// A new endpoint in one of these lists is a decision, so it has to be added here
	it('without a login', () => {
		expect(names((allow) => allow === 'everyone')).toEqual(['DELETE /auth', 'POST /auth', 'POST /join']);
	});

	it('with the backup token', () => {
		expect(names((allow) => allow.includes('backup'))).toEqual(['GET /backup/db', 'GET /export', 'POST /import']);
	});

	it('as somebody in the group', () => {
		expect(names((allow) => allow.includes('person'))).toEqual([
			'DELETE /album/sets/[id]',
			'DELETE /album/sets/[id]/photo',
			'DELETE /album/sets/[id]/photo/[photo]/reply',
			'DELETE /avatar/[id]',
			'DELETE /entries',
			'DELETE /entries/[id]/photo',
			'DELETE /feed/[id]/reply',
			'DELETE /push',
			'GET /album/download',
			'GET /album/sets/[id]/photo',
			'GET /avatar/[id]',
			'GET /entries/[id]/photo',
			'GET /push',
			'PATCH /push',
			'POST /album/sets',
			'POST /album/sets/[id]',
			'POST /album/sets/[id]/photo',
			'POST /album/sets/[id]/photo/[photo]/reaction',
			'POST /album/sets/[id]/photo/[photo]/reply',
			'POST /avatar/[id]',
			'POST /entries',
			'POST /entries/[id]/photo',
			'POST /feed/[id]/reaction',
			'POST /feed/[id]/reply',
			'POST /feed/[id]/view',
			'POST /feed/[id]/vote',
			'POST /goals',
			'POST /pin',
			'POST /push',
			'POST /view-season'
		]);
	});

	it('is the same in the second lock, mayOpen()', () => {
		const person = { personId: 1, isManager: false } as App.Locals;
		for (const { name, route, handler } of endpoints) {
			if (handler.allow.includes('person')) expect(mayOpen(`/api${route}`, person), name).toBe(true);
		}
		for (const page of ['/admin', '/admin/people', '/stats', '/person/2', '/boardgames', '/api/people', '/api/export']) expect(mayOpen(page, person), page).toBe(false);
		expect(mayOpen('/admin', { personId: 1, isManager: true } as App.Locals)).toBe(true);
	});

	it('is checked before anything else', async () => {
		for (const { name, handler } of endpoints) {
			if (handler.allow === 'everyone') continue;
			const locals = { isManager: false, usesReserveKey: false, sessions: [], locale: 'nl' };
			const response = await handler({ locals, request: new Request('http://x/'), url: new URL('http://x/'), params: {} } as unknown as Parameters<Endpoint>[0]);
			expect(response.status, name).toBe(401);
		}
	});
});

describe('the PINs', () => {
	it('has two old reserve PINs until a new one replaces both', () => {
		db.changeReservePin('old-one');
		expect(db.findReserveKey('old-one')).toBe('admin');
		const before = db.getReserveKeyFingerprint('admin');
		expect(db.changeReservePin('new-one')).toBe(true);
		expect(db.findReserveKey('old-one')).toBeUndefined();
		expect(db.getReserveKeyFingerprint('admin')).not.toBe(before);
	});

	it('never lets two logins have the same PIN', () => {
		const pin = db.generatePersonPin(1);
		expect(db.changeReservePin(pin)).toBe(false);
		expect(db.setPersonPin(2, pin)).toBe(false);
		expect(db.setPersonPin(2, 'new-one')).toBe(false);
	});

	it('takes managing away together with the PIN', () => {
		db.setManager(1, true);
		expect(db.getPerson(1)?.is_manager).toBe(1);
		db.removePersonPin(1);
		expect(db.getPerson(1)?.is_manager).toBe(0);
	});
});
