import { base } from '$app/paths';
import { L } from '$lib/stores/locale.svelte';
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
		me.personId === null ? { href: `${base}/admin`, label: L('Beheer', 'Manage') } : { href: `${base}/log`, label: L('Loggen', 'Log') },
		{ href: `${base}/feed`, label: 'Feed' },
		{ href: `${base}/stand`, label: L('Stand', 'Standings') },
		{ href: `${base}/album`, label: 'Album' },
		...(me.keepsBoardGames ? [{ href: `${base}/boardgames`, label: L('Spellen', 'Games') }] : [])
	];
}

/** Everything for managing the group. A new page for that goes in here, and under /admin. */
export function manageLinks(): MenuLink[] {
	return [
		{ href: `${base}/admin`, label: L('Overzicht', 'Overview'), icon: House },
		{ href: `${base}/admin/entries`, label: L('Logs', 'Entries'), icon: List },
		{ href: `${base}/admin/people`, label: L('Mensen', 'People'), icon: Users },
		{ href: `${base}/admin/seasons`, label: L('Seizoenen', 'Seasons'), icon: CalendarDays },
		{ href: `${base}/admin/sports`, label: L('Sporten', 'Sports'), icon: Dumbbell },
		{ href: `${base}/admin/export`, label: L('Back-up', 'Backup'), icon: ShieldCheck }
	];
}

/** What only managers can look at, among others to prepare New Year's Eve. */
export function insightLinks(): MenuLink[] {
	return [
		{ href: `${base}/add`, label: L('Voor iemand loggen', 'Log for someone'), icon: Plus },
		{ href: `${base}/stats`, label: L('Statistieken', 'Statistics'), icon: ChartNoAxesColumn },
		{ href: `${base}/history`, label: L('Historie', 'History'), icon: History },
		{ href: `${base}/countries`, label: L('Landen', 'Countries'), icon: MapIcon },
		{ href: `${base}/teasers`, label: 'Teasers', icon: MessageCircle },
		{ href: `${base}/film`, label: L('Jaarfilm', 'Year film'), icon: Film },
		{ href: `${base}/reveal`, label: L('Onthulling', 'Reveal'), icon: PartyPopper },
		{ href: `${base}/export`, label: L('Exporteren', 'Export'), icon: FileDown }
	];
}

/** Is this link for the page that is open, or for the page above it? */
export function isOpen(href: string, pathname: string): boolean {
	return pathname === href || (href !== `${base}/admin` && pathname.startsWith(`${href}/`));
}
