import type { Handle, HandleServerError, RequestEvent } from '@sveltejs/kit';
import os from 'os';
import { base } from '$app/paths';
import { building } from '$app/environment';
import { isRedirect, redirect } from '@sveltejs/kit';
import { verifySessions, signSessions, useSession, sessionForPage, AUTH_COOKIE, authCookieOptions } from '$lib/server/auth';
import { getPersonPinFingerprint, getRolePinFingerprint, isBoardGameKeeper } from '$lib/server/db';
import { startPhotoBackup } from '$lib/server/photoBackup';
import { startReminders } from '$lib/server/reminders';
import { VIEW_SEASON_COOKIE } from '$lib/server/viewSeason';

// The only pages and endpoints a participant can reach; everything else is for managing the group
const PARTICIPANT_PATHS = ['/log', '/api/auth', '/api/entries', '/api/goals', '/api/pin', '/api/avatar', '/feed', '/api/feed', '/album', '/api/album', '/stand', '/film', '/api/push', '/health', '/ping'];

// Only for who keeps the board games
const KEEPER_PATHS = ['/boardgames', '/api/boardgames'];

function participantMayAccess(pathname: string, locals: App.Locals): boolean {
	const paths = isBoardGameKeeper(locals) ? [...PARTICIPANT_PATHS, ...KEEPER_PATHS] : PARTICIPANT_PATHS;
	return paths.some((p) => pathname === base + p || pathname.startsWith(`${base + p}/`));
}

/** The page a request is for: the page itself, or the one that is open when it asks for data. */
function pageOf({ request, url, isDataRequest }: RequestEvent): [string, URLSearchParams] {
	let page = url;
	if (isDataRequest || !request.headers.get('accept')?.includes('text/html')) {
		const referer = request.headers.get('referer');
		if (referer && URL.canParse(referer) && new URL(referer).host === url.host) page = new URL(referer);
	}
	return [page.pathname.slice(base.length) || '/', page.searchParams];
}

if (!building) {
	startReminders();
	startPhotoBackup();
}

// Log network interfaces at startup
function logNetworkInterfaces() {
	const interfaces = os.networkInterfaces();
	console.log('🌐 Network interfaces:');
	for (const [name, addrs] of Object.entries(interfaces)) {
		if (!addrs) continue;
		for (const addr of addrs) {
			if (addr.internal) continue; // Skip loopback
			console.log(`   ${name}: ${addr.address} (${addr.family})`);
		}
	}
	// Also log loopback for debugging
	const loopback = interfaces['lo'] || interfaces['lo0'];
	if (loopback) {
		console.log('   Loopback:');
		for (const addr of loopback) {
			console.log(`     ${addr.address} (${addr.family})`);
		}
	}
}

// Startup logging
console.log('═══════════════════════════════════════════════════');
console.log('🚀 Starting Resolution Recap server...');
console.log('═══════════════════════════════════════════════════');
console.log('📍 Environment:', process.env.NODE_ENV || 'development');
console.log('📍 DB_PATH:', process.env.DB_PATH || './data/resolution-recap.db');
console.log('📍 HOST:', process.env.HOST || 'localhost');
console.log('📍 PORT:', process.env.PORT || '5173');
console.log('📍 ORIGIN:', process.env.ORIGIN || '(not set)');
logNetworkInterfaces();
console.log('═══════════════════════════════════════════════════');

// Test database connection on startup
let dbInitialized = false;
let dbError: Error | null = null;

async function initializeDatabase() {
	try {
		console.log('🗄️  Testing database connection...');
		const { db } = await import('$lib/server/db');
		
		// This will trigger lazy initialization
		const test = db.prepare('SELECT 1 as ok').get() as { ok: number };
		
		if (test?.ok === 1) {
			console.log('✅ Database connection verified');
			dbInitialized = true;
		} else {
			throw new Error('Database query returned unexpected result');
		}
	} catch (error) {
		dbError = error as Error;
		console.error('❌ Database connection failed:', error);
		console.error('Stack trace:', (error as Error).stack);
	}
}

// Initialize database immediately
initializeDatabase().then(() => {
	console.log('═══════════════════════════════════════════════════');
	if (dbInitialized) {
		console.log('✅ Server initialization complete - ready for requests');
	} else {
		console.log('⚠️  Server started but database initialization failed');
		console.log('⚠️  Some features may not work correctly');
	}
	console.log('═══════════════════════════════════════════════════');
}).catch((err) => {
	console.error('❌ Critical error during initialization:', err);
});

export const handle: Handle = async ({ event, resolve }) => {
	const startTime = Date.now();
	const requestId = crypto.randomUUID().slice(0, 8);
	
	// Log incoming request
	if (process.env.NODE_ENV === 'production') {
		console.log(`[${requestId}] → ${event.request.method} ${event.url.pathname}`);
	}

	try {
		// Check if database is available for non-static requests
		if (!event.url.pathname.startsWith('/_app') && 
		    !event.url.pathname.startsWith('/favicon') &&
		    !event.url.pathname.endsWith('.js') &&
		    !event.url.pathname.endsWith('.css') &&
		    !event.url.pathname.endsWith('.svg') &&
		    !event.url.pathname.endsWith('.png') &&
		    !event.url.pathname.endsWith('.ico')) {
			
			if (dbError && event.url.pathname !== '/health') {
				console.error(`[${requestId}] Database not available:`, dbError.message);
			}
		}

		const authCookie = event.cookies.get(AUTH_COOKIE);
		let sessions = verifySessions(authCookie).filter(
			(s) => s.pinFingerprint === (s.role === 'participant' ? getPersonPinFingerprint(s.personId!) : getRolePinFingerprint(s.role))
		);
		const session = sessionForPage(...pageOf(event), sessions);
		if (session) sessions = useSession(sessions, session);
		const role = session?.role;
		if (authCookie && !role) {
			// Only clear a cookie that is actually present and invalid. Clearing on a
			// missing cookie wiped valid logins whenever a request arrived without it.
			const { maxAge: _maxAge, ...options } = authCookieOptions();
			event.cookies.delete(AUTH_COOKIE, options);
		} else if (role && event.request.method === 'GET' && !event.url.pathname.startsWith('/_app')) {
			// Sliding session: push the expiry forward on each visit so active users never get logged out
			event.cookies.set(AUTH_COOKIE, signSessions(sessions), authCookieOptions());
		}
		event.locals.role = role;
		event.locals.personId = session?.personId;
		event.locals.sessions = sessions;
		const viewSeasonId = Number(event.cookies.get(VIEW_SEASON_COOKIE));
		if ((role === 'tracker' || role === 'admin') && Number.isInteger(viewSeasonId) && viewSeasonId > 0) {
			event.locals.viewSeasonId = viewSeasonId;
		}

		if (role === 'participant' && !participantMayAccess(event.url.pathname, event.locals)) {
			if (event.url.pathname.startsWith(`${base}/api/`)) {
				return new Response(JSON.stringify({ error: 'Unauthorized' }), {
					status: 401,
					headers: { 'Content-Type': 'application/json' }
				});
			}
			redirect(302, `${base}/log`);
		}

		event.locals.locale = event.cookies.get('locale') === 'en' ? 'en' : 'nl';
		const response = await resolve(event, {
			transformPageChunk: ({ html }) => html.replace('<html lang="nl">', `<html lang="${event.locals.locale}">`)
		});
		
		// Log response
		if (process.env.NODE_ENV === 'production') {
			const duration = Date.now() - startTime;
			console.log(`[${requestId}] ← ${response.status} (${duration}ms)`);
		}

		return response;
	} catch (error) {
		if (isRedirect(error)) throw error;
		const duration = Date.now() - startTime;
		console.error(`[${requestId}] ✖ ERROR after ${duration}ms:`, error);
		console.error(`[${requestId}] Stack:`, (error as Error).stack);
		throw error;
	}
};

// Global error handler for unhandled server errors
export const handleError: HandleServerError = async ({ error, event, status, message }) => {
	// 404s are expected (missing routes, stale SW cache, etc.) — don't alarm-log them
	if (status === 404) {
		return { message, code: 'not-found' };
	}

	const errorId = crypto.randomUUID().slice(0, 8);

	console.error('═══════════════════════════════════════════════════');
	console.error(`❌ UNHANDLED SERVER ERROR [${errorId}]`);
	console.error('═══════════════════════════════════════════════════');
	console.error('Status:', status);
	console.error('Message:', message);
	console.error('Path:', event.url.pathname);
	console.error('Method:', event.request.method);
	console.error('Error:', error);
	if (error instanceof Error) {
		console.error('Stack:', error.stack);
	}
	console.error('═══════════════════════════════════════════════════');

	return {
		message: `An unexpected error occurred (${errorId})`,
		code: errorId
	};
};
