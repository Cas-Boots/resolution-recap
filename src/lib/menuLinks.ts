import { resolve } from '$app/paths';
import { L } from '#lib/stores/locale.svelte.ts';
import CalendarDays from '@lucide/svelte/icons/calendar-days';
import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
import Dumbbell from '@lucide/svelte/icons/dumbbell';
import FileDown from '@lucide/svelte/icons/file-down';
import Film from '@lucide/svelte/icons/film';
import History from '@lucide/svelte/icons/history';
import House from '@lucide/svelte/icons/house';
import List from '@lucide/svelte/icons/list';
import MapIcon from '@lucide/svelte/icons/map';
import MessageCircle from '@lucide/svelte/icons/message-circle';
import PartyPopper from '@lucide/svelte/icons/party-popper';
import Plus from '@lucide/svelte/icons/plus';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import Users from '@lucide/svelte/icons/users';

export interface MenuLink {
	href: string;
	label: string;
	icon: typeof House;
}

export interface Me {
	personId: number | null;
	isManager: boolean;
	usesReserveKey: boolean;
	keepsBoardGames: boolean;
}

/** The bar at the top, the same for everybody. */
export function mainLinks(me: Me): { href: string; label: string }[] {
	return [
		// The reserve PIN is nobody in the group, so it has nothing to log for itself
		me.personId === null ? { href: resolve('admin'), label: L('Beheer', 'Manage') } : { href: resolve('log'), label: L('Loggen', 'Log') },
		{ href: resolve('feed'), label: 'Feed' },
		{ href: resolve('stand'), label: L('Stand', 'Standings') },
		{ href: resolve('album'), label: 'Album' },
		...(me.keepsBoardGames ? [{ href: resolve('boardgames'), label: L('Spellen', 'Games') }] : [])
	];
}

/** Everything for managing the group. A new page for that goes in here, and under /admin. */
export function manageLinks(): MenuLink[] {
	return [
		{ href: resolve('admin'), label: L('Overzicht', 'Overview'), icon: House },
		{ href: resolve('admin/entries'), label: L('Logs', 'Entries'), icon: List },
		{ href: resolve('admin/people'), label: L('Mensen', 'People'), icon: Users },
		{ href: resolve('admin/seasons'), label: L('Seizoenen', 'Seasons'), icon: CalendarDays },
		{ href: resolve('admin/sports'), label: L('Sporten', 'Sports'), icon: Dumbbell },
		{ href: resolve('admin/export'), label: L('Back-up', 'Backup'), icon: ShieldCheck }
	];
}

/** What only managers can look at, among others to prepare New Year's Eve. */
export function insightLinks(): MenuLink[] {
	return [
		{ href: resolve('add'), label: L('Voor iemand loggen', 'Log for someone'), icon: Plus },
		{ href: resolve('stats'), label: L('Statistieken', 'Statistics'), icon: ChartNoAxesColumn },
		{ href: resolve('history'), label: L('Historie', 'History'), icon: History },
		{ href: resolve('countries'), label: L('Landen', 'Countries'), icon: MapIcon },
		{ href: resolve('teasers'), label: 'Teasers', icon: MessageCircle },
		{ href: resolve('film'), label: L('Jaarfilm', 'Year film'), icon: Film },
		{ href: resolve('reveal'), label: L('Onthulling', 'Reveal'), icon: PartyPopper },
		{ href: resolve('export'), label: L('Exporteren', 'Export'), icon: FileDown }
	];
}

/** Is this link for the page that is open, or for the page above it? */
export function isOpen(href: string, pathname: string): boolean {
	return pathname === href || (href !== resolve('admin') && pathname.startsWith(`${href}/`));
}
