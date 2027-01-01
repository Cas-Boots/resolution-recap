<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { L } from '$lib/stores/locale.svelte';
	import type { Login } from '$lib/logins';
	import { menuLinks } from '$lib/menuLinks';
	import MainMenu from './MainMenu.svelte';
	import Menu from '@lucide/svelte/icons/menu';

	interface Props {
		role: 'tracker' | 'admin';
		onLogout: () => void;
		/** New sports the admin still has to sort out */
		sportsToReview?: number;
		/** Other logins of this device */
		otherLogins?: Login[];
	}

	let { role, onLogout, sportsToReview = 0, otherLogins = [] }: Props = $props();

	let menu: MainMenu | undefined = $state();

	const links = $derived(menuLinks(role));
	const badge = (href: string) => (href === `${base}/admin/sports` ? sportsToReview : 0);

	function isActive(href: string): boolean {
		const path = page.url.pathname;
		// The two home pages are a prefix of everything below them
		if (href === `${base}/` || href === `${base}/admin`) return path === href;
		return path === href || path.startsWith(`${href}/`);
	}

	const moreActive = $derived(links.more.some((link) => isActive(link.href)));
</script>

{#snippet count(n: number, classes = '')}
	{#if n}
		<span class="count {classes}"><span aria-hidden="true">{n > 99 ? '99+' : n}</span><span class="sr-only">, {n} {L('te bekijken', 'to review')}</span></span>
	{/if}
{/snippet}

<!-- Wide screens: everything in one bar -->
<nav aria-label={L('Hoofdmenu', 'Main menu')} class="hidden lg:block sticky top-0 z-40 bg-field text-white border-b border-white/20 print:hidden">
	<div class="max-w-6xl mx-auto px-6 flex items-center h-14 gap-1">
		<a href={links.main[0].href} class="font-extrabold text-xl mr-4">Recap</a>
		{#each [...links.main, ...links.more] as link, i}
			<!-- The tracker has many links: on a narrow screen "Recap" is the way home -->
			<a
				href={link.href}
				aria-current={isActive(link.href) ? 'page' : undefined}
				class="px-1.5 xl:px-2.5 h-full {i === 0 && links.more.length > 0 ? 'hidden xl:flex' : 'flex'} items-center text-[0.9375rem] border-b-4 {isActive(link.href)
					? 'border-gold font-bold'
					: 'border-transparent font-medium text-white/85 hover:text-white'}"
			>
				{link.label}{@render count(badge(link.href), 'ml-1')}
			</a>
		{/each}
		<button type="button" onclick={() => menu?.open()} aria-haspopup="dialog" class="ml-auto flex items-center gap-2 min-h-11 px-3 rounded-lg font-semibold hover:bg-white/15">
			<Menu size={20} aria-hidden="true" />Menu
		</button>
	</div>
</nav>

<!-- Phones and tablets: bar within reach of the thumb -->
<nav
	aria-label={L('Hoofdmenu', 'Main menu')}
	class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-gray-200 pb-[env(safe-area-inset-bottom)] print:hidden"
>
	<div class="flex h-16 max-w-xl mx-auto px-1">
		{#each links.main as link}
			{@const Icon = link.icon}
			<a
				href={link.href}
				aria-current={isActive(link.href) ? 'page' : undefined}
				class="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 {isActive(link.href) ? 'text-brand-600 font-bold' : 'text-gray-600 font-medium'}"
			>
				<span class="relative">
					<Icon size={24} strokeWidth={isActive(link.href) ? 2.5 : 1.9} aria-hidden="true" />
					{@render count(badge(link.href), 'absolute -top-1.5 left-3.5')}
				</span>
				<span class="text-xs">{link.label}</span>
			</a>
		{/each}
		<button
			type="button"
			onclick={() => menu?.open()}
			aria-haspopup="dialog"
			class="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 {moreActive ? 'text-brand-600 font-bold' : 'text-gray-600 font-medium'}"
		>
			<Menu size={24} strokeWidth={moreActive ? 2.5 : 1.9} aria-hidden="true" />
			<span class="text-xs">Menu</span>
		</button>
	</div>
</nav>

<MainMenu bind:this={menu} {role} {otherLogins} {onLogout} />

<style>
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
</style>
