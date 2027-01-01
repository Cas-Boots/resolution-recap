import { redirect } from '@sveltejs/kit';
import { sequence, type Handle, type HandleServerError, type ServerInit } from '@sveltejs/kit/hooks';
import { resolve as pathTo } from '$app/paths';
import { compress } from '#lib/server/compress.ts';
import { db } from '#lib/server/db/index.ts';
import { startPhotoBackup } from '#lib/server/photoBackup.ts';
import { startReminders } from '#lib/server/reminders.ts';
import { mayOpen, readSessions } from '#lib/server/sessions.ts';

const isProduction = process.env.NODE_ENV === 'production';

/** Runs once, before the first request. */
export const init: ServerInit = () => {
	console.log(`🚀 Resolution Recap starts (${process.env.NODE_ENV ?? 'development'}), ORIGIN ${process.env.ORIGIN ?? 'not set'}`);
	try {
		// Opens the database and brings it up to date
		db.prepare('SELECT 1').get();
	} catch {
		// Already logged. The server keeps running, so /health can tell what is wrong
		return;
	}
	startReminders();
	startPhotoBackup();
};

const log: Handle = async ({ event, resolve }) => {
	const start = performance.now();
	const response = await resolve(event);
	if (isProduction) console.log(`${event.request.method} ${event.url.pathname} ${response.status} (${Math.round(performance.now() - start)}ms)`);
	return response;
};

const authenticate: Handle = ({ event, resolve }) => {
	// Must also answer when the database is broken
	if (event.url.pathname === pathTo('health')) {
		Object.assign(event.locals, { sessions: [], isManager: false, usesReserveKey: false, locale: 'nl' });
		return resolve(event);
	}
	readSessions(event);
	if (!mayOpen(event.url.pathname, event.locals)) {
		if (event.url.pathname.startsWith(`${pathTo('')}api/`)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
		redirect(302, pathTo('log'));
	}
	return resolve(event);
};

const render: Handle = async ({ event, resolve }) => {
	const response = await resolve(event, {
		// The font too, else the text jumps when it arrives. Only the letters that we use
		preload: ({ type, path }) => type === 'js' || type === 'css' || (type === 'font' && path.includes('archivo-latin-standard')),
		transformPageChunk: ({ html }) => html.replace('<html lang="nl">', `<html lang="${event.locals.locale}">`)
	});
	return compress(event.request, response);
};

export const handle = sequence(log, authenticate, render);

export const handleError: HandleServerError = ({ kind, error, event }) => {
	// Expected: wrong links, old versions of the app and pages somebody may not open
	if (kind !== 'unknown') return { code: kind };

	const code = crypto.randomUUID().slice(0, 8);
	console.error(`❌ [${code}] ${event.request.method} ${event.url.pathname}\n`, error);
	return { message: `An unexpected error occurred (${code})`, code };
};
