import type { RequestEvent } from '@sveltejs/kit';
import { base } from '$app/paths';
import { AUTH_COOKIE, authCookieOptions, signSessions, useSession, verifySessions, type Session } from './auth';
import { getPersonPinFingerprint, getRolePinFingerprint, isBoardGameKeeper } from './db';
import { VIEW_SEASON_COOKIE } from './viewSeason';

// The only pages and endpoints a participant can reach; everything else is for managing the group
const PARTICIPANT_PATHS = ['/log', '/api/auth', '/api/entries', '/api/goals', '/api/pin', '/api/avatar', '/feed', '/api/feed', '/album', '/api/album', '/stand', '/film', '/api/push', '/health', '/ping'];

// Only for who keeps the board games
const KEEPER_PATHS = ['/boardgames', '/api/boardgames'];

/** May the login in use open this address at all? What it may do there, each page and endpoint checks itself. */
export function mayOpen(pathname: string, locals: App.Locals): boolean {
	if (locals.role !== 'participant') return true;
	const paths = isBoardGameKeeper(locals) ? [...PARTICIPANT_PATHS, ...KEEPER_PATHS] : PARTICIPANT_PATHS;
	return paths.some((p) => pathname === base + p || pathname.startsWith(`${base + p}/`));
}

/** A new PIN ends the sessions made with the old one. */
function isCurrent(session: Session): boolean {
	return session.pinFingerprint === (session.role === 'participant' ? getPersonPinFingerprint(session.personId!) : getRolePinFingerprint(session.role));
}

/** Finds out from the cookie who this is, and puts that in `locals`. */
export function readSessions({ cookies, locals, request, url }: RequestEvent): void {
	const isPage = request.method === 'GET';
	const cookie = cookies.get(AUTH_COOKIE);
	let sessions = verifySessions(cookie).filter(isCurrent);

	// /log only exists for yourself: notifications and the "take a photo" shortcut must work while managing
	const self = sessions.find((s) => s.role === 'participant');
	if (self && isPage && url.pathname === `${base}/log`) sessions = useSession(sessions, self);

	const session = sessions.at(0);
	if (cookie && !session) {
		// Only clear a cookie that is actually present and invalid. Clearing on a
		// missing cookie wiped valid logins whenever a request arrived without it.
		const { maxAge: _maxAge, ...options } = authCookieOptions();
		cookies.delete(AUTH_COOKIE, options);
	} else if (session && isPage) {
		// Sliding session: push the expiry forward on each visit so active users never get logged out
		cookies.set(AUTH_COOKIE, signSessions(sessions), authCookieOptions());
	}

	locals.sessions = sessions;
	locals.role = session?.role;
	locals.personId = session?.personId;
	locals.locale = cookies.get('locale') === 'en' ? 'en' : 'nl';

	const viewSeasonId = Number(cookies.get(VIEW_SEASON_COOKIE));
	const managesGroup = session?.role === 'tracker' || session?.role === 'admin';
	if (managesGroup && Number.isInteger(viewSeasonId) && viewSeasonId > 0) locals.viewSeasonId = viewSeasonId;
}
