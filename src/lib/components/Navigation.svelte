<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { L } from '$lib/stores/locale.svelte';
	import { isOpen, mainLinks, manageLinks, type Me } from '$lib/menuLinks';
	import CountBadge from './CountBadge.svelte';
	import ManagerMenu from './ManagerMenu.svelte';
	import UpdateBar from './UpdateBar.svelte';
	import Menu from '@lucide/svelte/icons/menu';

	interface Props {
		me: Me;
		/** The newest photo in the feed of somebody else */
		latestFeedId: number;
		/** New sports that a manager still has to sort out */
		sportsToReview: number;
	}

	let { me, latestFeedId, sportsToReview }: Props = $props();

	let menu: ManagerMenu | undefined = $state();
	const path = $derived(page.url.pathname);
	const links = $derived(mainLinks(me));
	const managing = $derived(path === `${base}/admin` || path.startsWith(`${base}/admin/`));
	// With five pages, and a menu, a phone has no room to spare
	const tight = $derived(links.length > 4);

	// A dot on "Feed" until the newest photo of somebody else has been seen on this phone
	const SEEN = 'feed-seen';
	let feedSeen = $state(Infinity);
	$effect(() => {
		const latest = Math.max(latestFeedId, ...(page.data.posts ?? []).map((p: { id: number }) => p.id));
		try {
			if (page.route.id === '/feed') localStorage.setItem(SEEN, String(latest));
			feedSeen = Number(localStorage.getItem(SEEN) ?? 0);
		} catch {
			// Private mode: no dot then
		}
	});

	/** On a phone the pages of Beheer do not fit next to each other: bring the open one into view */
	function keepInView(link: HTMLElement, active: boolean) {
		const show = (is: boolean) => {
			const row = link.parentElement;
			if (is && row) row.scrollLeft = link.offsetLeft - row.offsetLeft - (row.clientWidth - link.clientWidth) / 2;
		};
		show(active);
		return { update: show };
	}
</script>

<header class="sticky top-0 z-30 bg-field text-white border-b border-white/25 print:hidden">
	<div class="max-w-4xl mx-auto px-3 min-[375px]:px-4 flex items-center gap-1 pt-[env(safe-area-inset-top)]">
		<nav aria-label={L('Hoofdmenu', 'Main menu')} class="flex flex-1 {tight ? 'justify-between sm:justify-start sm:gap-6' : 'gap-4 min-[375px]:gap-6'}">
			{#each links as link (link.href)}
				{@const active = isOpen(link.href, path) || (managing && link.href === `${base}/admin`)}
				<a
					href={link.href}
					aria-current={active ? 'page' : undefined}
					class="relative flex min-h-12 items-center border-b-4 {tight ? 'text-[0.9375rem] min-[375px]:text-base sm:text-lg' : 'min-[375px]:text-lg'} {active ? 'border-gold font-extrabold' : 'border-transparent font-semibold text-white/85'}"
				>
					{link.label}
					{#if link.href === `${base}/feed` && latestFeedId > feedSeen}
						<span class="absolute -right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-gold"><span class="sr-only">{L('nieuwe foto’s', 'new photos')}</span></span>
					{/if}
				</a>
			{/each}
		</nav>
		{#if me.isManager}
			<button type="button" onclick={() => menu?.open()} aria-haspopup="dialog" class="relative -mr-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg font-semibold hover:bg-white/15 {managing ? 'text-gold' : ''}">
				<Menu size={24} aria-hidden="true" /><span class="max-sm:sr-only">{L('Beheer', 'Manage')}</span>
				{#if sportsToReview > 0}<span class="absolute right-0 top-0"><CountBadge count={sportsToReview} /></span>{/if}
			</button>
		{/if}
	</div>
	{#if managing}
		<nav aria-label={L('Beheer', 'Manage')} class="border-t border-white/25">
			<div class="row max-w-4xl mx-auto px-1 min-[375px]:px-2 flex overflow-x-auto">
				{#each manageLinks() as link (link.href)}
					{@const active = isOpen(link.href, path)}
					<a href={link.href} use:keepInView={active} aria-current={active ? 'page' : undefined} class="flex min-h-11 shrink-0 items-center gap-1 px-2 {active ? 'font-extrabold underline decoration-gold decoration-4 underline-offset-8' : 'font-medium text-white/85'}">
						{link.label}{#if link.href === `${base}/admin/sports`}<CountBadge count={sportsToReview} />{/if}
					</a>
				{/each}
			</div>
		</nav>
	{/if}
	<UpdateBar />
</header>
{#if me.isManager}<ManagerMenu bind:this={menu} {sportsToReview} />{/if}

<style>
	.row {
		scrollbar-width: none;
	}
</style>
