import type { RequestEvent } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { AUTH_COOKIE, authCookieOptions, signSessions, verifySessions, type Session } from './auth';
import { getPerson, getPersonPinFingerprint, getReserveKeyFingerprint, getSeasonById, isBoardGameKeeper, maySeeSeason } from './db';
import { VIEW_SEASON_COOKIE } from './viewSeason';

// What somebody who does not manage the group can open; everything else is for managing it
const PERSON_PATHS = ['log', 'api/auth', 'api/entries', 'api/goals', 'api/pin', 'api/avatar', 'feed', 'api/feed', 'album', 'api/album', 'stand', 'achievements', 'film', 'history', 'api/view-season', 'api/push', 'health', 'ping'].map((path) => resolve('') + path);

// Only for who keeps the board games
const KEEPER_PATHS = ['boardgames', 'api/boardgames'].map((path) => resolve('') + path);

/**
 * May this login open this address at all? What it may do there, each page and endpoint checks itself;
 * this is a second lock, for when one of them forgets to.
 */
export function mayOpen(pathname: string, locals: App.Locals): boolean {
	if (locals.isManager || locals.personId === undefined || pathname === resolve('')) return true;
	const paths = isBoardGameKeeper(locals) ? [...PERSON_PATHS, ...KEEPER_PATHS] : PERSON_PATHS;
	return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** A new PIN ends the logins made with the old one. */
const isCurrent = (session: Session) =>
	session.fingerprint === ('person' in session ? getPersonPinFingerprint(session.person) : getReserveKeyFingerprint(session.key));

/** Finds out from the cookie who this is, and puts that in `locals`. */
export function readSessions({ cookies, locals, request }: RequestEvent): void {
	const cookie = cookies.get(AUTH_COOKIE);
	const sessions = verifySessions(cookie).filter(isCurrent);

	if (cookie && sessions.length === 0) {
		// Only clear a cookie that is actually present and invalid. Clearing on a
		// missing cookie wiped valid logins whenever a request arrived without it.
		const { maxAge: _maxAge, ...options } = authCookieOptions();
		cookies.delete(AUTH_COOKIE, options);
	} else if (cookie && request.method === 'GET') {
		// Sliding session: push the expiry forward on each visit so active users never get logged out
		cookies.set(AUTH_COOKIE, signSessions(sessions), authCookieOptions());
	}

	locals.sessions = sessions;
	locals.personId = sessions.find((s) => 'person' in s)?.person;
	locals.usesReserveKey = sessions.some((s) => 'key' in s);
	locals.isManager = locals.usesReserveKey || (locals.personId !== undefined && !!getPerson(locals.personId)?.is_manager);
	locals.locale = cookies.get('locale') === 'en' ? 'en' : 'nl';

	const viewSeasonId = Number(cookies.get(VIEW_SEASON_COOKIE));
	if (Number.isInteger(viewSeasonId) && viewSeasonId > 0 && (locals.isManager || locals.personId !== undefined)) {
		const season = getSeasonById(viewSeasonId);
		if (season && maySeeSeason(season, locals.isManager)) locals.viewSeasonId = season.id;
	}
}
