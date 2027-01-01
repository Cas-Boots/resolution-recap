import { base } from '$app/paths';
import { getT, L } from '$lib/stores/locale.svelte';
import type { Role } from '$lib/seasonRules';
import CalendarDays from '@lucide/svelte/icons/calendar-days';
import Camera from '@lucide/svelte/icons/camera';
import Dumbbell from '@lucide/svelte/icons/dumbbell';
import FileDown from '@lucide/svelte/icons/file-down';
import Film from '@lucide/svelte/icons/film';
import History from '@lucide/svelte/icons/history';
import House from '@lucide/svelte/icons/house';
import Images from '@lucide/svelte/icons/images';
import List from '@lucide/svelte/icons/list';
import MapIcon from '@lucide/svelte/icons/map';
import MessageCircle from '@lucide/svelte/icons/message-circle';
import PartyPopper from '@lucide/svelte/icons/party-popper';
import Plus from '@lucide/svelte/icons/plus';
import Settings from '@lucide/svelte/icons/settings';
import Trophy from '@lucide/svelte/icons/trophy';
import Users from '@lucide/svelte/icons/users';

export interface MenuLink {
	href: string;
	label: string;
	icon: typeof House;
}

/**
 * The pages of a role: `main` is always in view in the bar, `more` only in the menu.
 * `besideSelf`: this device is also logged in as a person, whose pages open unless the tracker's are asked for.
 */
export function menuLinks(role: Role, besideSelf = false): { main: MenuLink[]; more: MenuLink[] } {
	const t = getT();
	const shared = besideSelf ? '?tracker' : '';
	if (role === 'participant') {
		return {
			main: [
				{ href: `${base}/log`, label: L('Loggen', 'Log'), icon: Plus },
				{ href: `${base}/feed`, label: 'Feed', icon: Camera },
				{ href: `${base}/stand`, label: L('Stand', 'Standings'), icon: Trophy },
				{ href: `${base}/album`, label: 'Album', icon: Images }
			],
			more: []
		};
	}
	if (role === 'admin') {
		return {
			main: [
				{ href: `${base}/admin`, label: L('Seizoenen', 'Seasons'), icon: CalendarDays },
				{ href: `${base}/admin/entries`, label: L('Logs', 'Entries'), icon: List },
				{ href: `${base}/admin/people`, label: L('Mensen', 'People'), icon: Users },
				{ href: `${base}/admin/sports`, label: L('Sporten', 'Sports'), icon: Dumbbell },
				{ href: `${base}/admin/export`, label: L('Back-up', 'Backup'), icon: FileDown }
			],
			more: []
		};
	}
	return {
		main: [
			{ href: `${base}/${shared}`, label: t.nav.home, icon: House },
			{ href: `${base}/add`, label: t.nav.add, icon: Plus },
			{ href: `${base}/stats`, label: L('Stand', 'Stats'), icon: Trophy },
			{ href: `${base}/history`, label: L('Historie', 'History'), icon: History }
		],
		more: [
			{ href: `${base}/feed${shared}`, label: 'Feed', icon: Camera },
			{ href: `${base}/album${shared}`, label: 'Album', icon: Images },
			{ href: `${base}/countries`, label: t.nav.countries, icon: MapIcon },
			{ href: `${base}/teasers`, label: 'Teasers', icon: MessageCircle },
			{ href: `${base}/film${shared}`, label: L('Jaarfilm', 'Year film'), icon: Film },
			{ href: `${base}/reveal`, label: L('Onthulling', 'Reveal'), icon: PartyPopper },
			{ href: `${base}/export`, label: L('Exporteren', 'Export'), icon: FileDown },
			{ href: `${base}/settings`, label: t.nav.settings, icon: Settings }
		]
	};
}
