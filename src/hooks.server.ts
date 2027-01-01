import { json, redirect, type Handle, type HandleServerError, type ServerInit } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { base } from '$app/paths';
import { compress } from '$lib/server/compress';
import { db } from '$lib/server/db';
import { startPhotoBackup } from '$lib/server/photoBackup';
import { startReminders } from '$lib/server/reminders';
import { mayOpen, readSessions } from '$lib/server/sessions';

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
	if (event.url.pathname === `${base}/health`) {
		Object.assign(event.locals, { sessions: [], isManager: false, usesReserveKey: false, locale: 'nl' });
		return resolve(event);
	}
	readSessions(event);
	if (!mayOpen(event.url.pathname, event.locals)) {
		if (event.url.pathname.startsWith(`${base}/api/`)) return json({ error: 'Unauthorized' }, { status: 401 });
		redirect(302, `${base}/log`);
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

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	// Expected: wrong links and old versions of the app
	if (status === 404) return { message, code: 'not-found' };

	const code = crypto.randomUUID().slice(0, 8);
	console.error(`❌ [${code}] ${event.request.method} ${event.url.pathname} ${status} ${message}\n`, error);
	return { message: `An unexpected error occurred (${code})`, code };
};
