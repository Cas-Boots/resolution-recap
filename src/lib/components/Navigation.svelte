<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { getLocale, getT, L, toggleLocale } from '$lib/stores/locale.svelte';
	import SwitchLogin from './SwitchLogin.svelte';
	import type { Login } from '$lib/logins';
	import { disablePush } from '$lib/push';
	import House from '@lucide/svelte/icons/house';
	import Plus from '@lucide/svelte/icons/plus';
	import Trophy from '@lucide/svelte/icons/trophy';
	import History from '@lucide/svelte/icons/history';
	import Menu from '@lucide/svelte/icons/menu';
	import Camera from '@lucide/svelte/icons/camera';
	import MapIcon from '@lucide/svelte/icons/map';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Film from '@lucide/svelte/icons/film';
	import PartyPopper from '@lucide/svelte/icons/party-popper';
	import FileDown from '@lucide/svelte/icons/file-down';
	import Settings from '@lucide/svelte/icons/settings';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import List from '@lucide/svelte/icons/list';
	import Images from '@lucide/svelte/icons/images';
	import Users from '@lucide/svelte/icons/users';
	import Dumbbell from '@lucide/svelte/icons/dumbbell';
	import LogOut from '@lucide/svelte/icons/log-out';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { loadLatest } from '$lib/update';
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';
	import Languages from '@lucide/svelte/icons/languages';

	interface Props {
		role: 'tracker' | 'admin';
		onLogout: () => void;
		/** New sports the admin still has to sort out */
		sportsToReview?: number;
		/** Other logins of this device */
		otherLogins?: Login[];
	}

	type Link = { href: string; label: string; icon: typeof House; badge?: number };

	let { role, onLogout, sportsToReview = 0, otherLogins = [] }: Props = $props();

	const t = $derived(getT());
	let darkMode = $state(false);
	let sheet: HTMLDialogElement | undefined = $state();

	// app.html already set the class before the first paint
	onMount(() => {
		darkMode = document.documentElement.classList.contains('dark');
	});

	function toggleDarkMode() {
		darkMode = !darkMode;
		document.documentElement.classList.toggle('dark', darkMode);
		try {
			localStorage.setItem('darkMode', String(darkMode));
		} catch {
			// Private mode: the choice lasts until the page closes
		}
	}

	const primaryLinks = $derived<Link[]>([
		{ href: `${base}/`, label: t.nav.home, icon: House },
		{ href: `${base}/add`, label: t.nav.add, icon: Plus },
		{ href: `${base}/stats`, label: L('Stand', 'Stats'), icon: Trophy },
		{ href: `${base}/history`, label: L('Historie', 'History'), icon: History }
	]);

	const secondaryLinks = $derived<Link[]>([
		{ href: `${base}/feed`, label: 'Feed', icon: Camera },
		{ href: `${base}/album`, label: 'Album', icon: Images },
		{ href: `${base}/countries`, label: t.nav.countries, icon: MapIcon },
		{ href: `${base}/teasers`, label: 'Teasers', icon: MessageCircle },
		{ href: `${base}/film`, label: L('Jaarfilm', 'Year film'), icon: Film },
		{ href: `${base}/reveal`, label: L('Onthulling', 'Reveal'), icon: PartyPopper },
		{ href: `${base}/export`, label: L('Exporteren', 'Export'), icon: FileDown },
		{ href: `${base}/settings`, label: t.nav.settings, icon: Settings }
	]);

	const adminLinks = $derived<Link[]>([
		{ href: `${base}/admin`, label: L('Seizoenen', 'Seasons'), icon: CalendarDays },
		{ href: `${base}/admin/entries`, label: L('Logs', 'Entries'), icon: List },
		{ href: `${base}/admin/people`, label: L('Mensen', 'People'), icon: Users },
		{ href: `${base}/admin/sports`, label: L('Sporten', 'Sports'), icon: Dumbbell, badge: sportsToReview },
		{ href: `${base}/admin/export`, label: L('Back-up', 'Backup'), icon: FileDown }
	]);

	const mainLinks = $derived(role === 'admin' ? adminLinks : primaryLinks);
	const moreLinks = $derived(role === 'admin' ? [] : secondaryLinks);

	function isActive(href: string): boolean {
		const path = page.url.pathname;
		// The two home pages are a prefix of everything below them
		if (href === `${base}/` || href === `${base}/admin`) return path === href;
		return path === href || path.startsWith(`${href}/`);
	}

	const moreActive = $derived(moreLinks.some((link) => isActive(link.href)));

	async function handleLogout() {
		sheet?.close();
		await disablePush().catch(() => {});
		const res = await fetch(`${base}/api/auth`, { method: 'DELETE' });
		if (res.ok) onLogout();
	}
</script>

{#snippet count(n: number | undefined, classes = '')}
	{#if n}
		<span class="count {classes}"><span aria-hidden="true">{n > 99 ? '99+' : n}</span><span class="sr-only">, {n} {L('te bekijken', 'to review')}</span></span>
	{/if}
{/snippet}

{#snippet preferences(buttonClass: string)}
	<button type="button" onclick={toggleLocale} class={buttonClass}>
		<Languages size={20} aria-hidden="true" />
		<span>{getLocale() === 'nl' ? 'English' : 'Nederlands'}</span>
	</button>
	<button type="button" onclick={toggleDarkMode} class={buttonClass}>
		{#if darkMode}<Sun size={20} aria-hidden="true" />{:else}<Moon size={20} aria-hidden="true" />{/if}
		<span>{darkMode ? L('Licht', 'Light') : L('Donker', 'Dark')}</span>
	</button>
	<button type="button" onclick={loadLatest} class={buttonClass}>
		<RefreshCw size={20} aria-hidden="true" />
		<span>{L('Nieuwste versie', 'Newest version')}</span>
	</button>
	<button type="button" onclick={handleLogout} class={buttonClass}>
		<LogOut size={20} aria-hidden="true" />
		<span>{t.log.logout}</span>
	</button>
{/snippet}

<!-- Wide screens: everything in one bar -->
<nav aria-label={L('Hoofdmenu', 'Main menu')} class="hidden lg:block sticky top-0 z-40 bg-field text-white border-b border-white/20 print:hidden">
	<div class="max-w-6xl mx-auto px-6 flex items-center h-14 gap-1">
		<a href={mainLinks[0].href} class="font-extrabold text-xl mr-4">Recap</a>
		{#each [...mainLinks, ...moreLinks] as link, i}
			<!-- The tracker has many links: on a narrow screen "Recap" is the way home -->
			<a
				href={link.href}
				aria-current={isActive(link.href) ? 'page' : undefined}
				class="px-1.5 xl:px-2.5 h-full {i === 0 && moreLinks.length > 0 ? 'hidden xl:flex' : 'flex'} items-center text-[0.9375rem] border-b-4 {isActive(link.href)
					? 'border-gold font-bold'
					: 'border-transparent font-medium text-white/85 hover:text-white'}"
			>
				{link.label}{@render count(link.badge, 'ml-1')}
			</a>
		{/each}
		<div class="icon-only ml-auto flex">
			{@render preferences('pref min-w-11 min-h-11 flex items-center justify-center rounded-lg hover:bg-white/15')}
		</div>
	</div>
	{#if otherLogins.length > 0}
		<div class="border-t border-white/20">
			<div class="max-w-6xl mx-auto px-6 flex justify-end gap-2">
				<SwitchLogin logins={otherLogins} class="flex items-center gap-2 min-h-11 px-3 rounded-lg font-semibold hover:bg-white/15" />
			</div>
		</div>
	{/if}
</nav>

<!-- Phones and tablets: bar within reach of the thumb -->
<nav
	aria-label={L('Hoofdmenu', 'Main menu')}
	class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-gray-200 pb-[env(safe-area-inset-bottom)] print:hidden"
>
	<div class="flex h-16 max-w-xl mx-auto px-1">
		{#each mainLinks as link}
			{@const Icon = link.icon}
			<a
				href={link.href}
				aria-current={isActive(link.href) ? 'page' : undefined}
				class="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 {isActive(link.href) ? 'text-brand-600 font-bold' : 'text-gray-600 font-medium'}"
			>
				<span class="relative">
					<Icon size={24} strokeWidth={isActive(link.href) ? 2.5 : 1.9} aria-hidden="true" />
					{@render count(link.badge, 'absolute -top-1.5 left-3.5')}
				</span>
				<span class="text-xs">{link.label}</span>
			</a>
		{/each}
		<button
			type="button"
			onclick={() => sheet?.showModal()}
			aria-haspopup="dialog"
			class="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 {moreActive ? 'text-brand-600 font-bold' : 'text-gray-600 font-medium'}"
		>
			<span class="relative">
				<Menu size={24} strokeWidth={moreActive ? 2.5 : 1.9} aria-hidden="true" />
			</span>
			<span class="text-xs">{L('Meer', 'More')}</span>
		</button>
	</div>
</nav>

<dialog
	bind:this={sheet}
	aria-label={L('Meer', 'More')}
	onclick={(e) => e.target === sheet && sheet?.close()}
	class="sheet lg:hidden bg-surface text-gray-800 safe-area-bottom"
>
	<div class="p-3">
		<SwitchLogin logins={otherLogins} class="flex w-full items-center gap-4 min-h-13 px-3 rounded-lg text-lg font-bold text-brand-700" />
		{#each moreLinks as link}
			{@const Icon = link.icon}
			<a
				href={link.href}
				onclick={() => sheet?.close()}
				aria-current={isActive(link.href) ? 'page' : undefined}
				class="flex items-center gap-4 min-h-13 px-3 rounded-lg text-lg {isActive(link.href) ? 'bg-brand-50 text-brand-700 font-bold' : 'font-medium'}"
			>
				<Icon size={22} aria-hidden="true" />
				{link.label}{@render count(link.badge, 'ml-auto')}
			</a>
		{/each}
		<div class="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-gray-200">
			{@render preferences('btn btn-quiet btn-sm flex-1 min-h-11')}
		</div>
		<button type="button" onclick={() => sheet?.close()} class="btn w-full mt-2">{L('Sluiten', 'Close')}</button>
	</div>
</dialog>

<style>
	.icon-only :global(.pref span) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.count {
		display: inline-grid;
		place-items: center;
		min-width: 1.25rem;
		height: 1.25rem;
		padding: 0 0.3rem;
		border-radius: 999px;
		background: var(--color-alert);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 700;
		line-height: 1;
	}
	.sheet {
		width: 100%;
		max-width: 36rem;
		margin: auto auto 0;
		border-radius: 1rem 1rem 0 0;
	}
	.sheet[open] {
		animation: rise 0.22s ease-out;
	}
	.sheet::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
</style>
