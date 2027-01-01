<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { insightLinks, isOpen, manageLinks, type MenuLink } from '$lib/menuLinks';
	import { logout } from '$lib/login';
	import { getLocale, getT, L, toggleLocale } from '$lib/stores/locale.svelte';
	import { loadLatest } from '$lib/update';
	import CountBadge from './CountBadge.svelte';
	import LogOut from '@lucide/svelte/icons/log-out';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';
	import Languages from '@lucide/svelte/icons/languages';

	let { sportsToReview }: { sportsToReview: number } = $props();

	let sheet: HTMLDialogElement | undefined = $state();
	let darkMode = $state(false);
	let error = $state('');

	// app.html already set the class before the first paint
	onMount(() => {
		darkMode = document.documentElement.classList.contains('dark');
	});

	export function open() {
		error = '';
		sheet?.showModal();
	}

	function toggleDarkMode() {
		darkMode = !darkMode;
		document.documentElement.classList.toggle('dark', darkMode);
		try {
			localStorage.setItem('darkMode', String(darkMode));
		} catch {
			// Private mode: the choice lasts until the page closes
		}
	}

	async function leave() {
		error = '';
		if (!(await logout())) error = L('Uitloggen is niet gelukt. Controleer je internet.', 'Logging out failed. Check your internet.');
	}
</script>

{#snippet group(id: string, title: string, links: MenuLink[])}
	<section aria-labelledby="menu-{id}" class="pb-3 mb-3 border-b border-gray-200">
		<h2 id="menu-{id}" class="px-3 pb-1 font-extrabold">{title}</h2>
		<ul class="grid grid-cols-2 gap-x-2">
			{#each links as link (link.href)}
				{const Icon = $derived(link.icon)}
				{const active = $derived(isOpen(link.href, page.url.pathname))}
				<li>
					<a href={link.href} onclick={() => sheet?.close()} aria-current={active ? 'page' : undefined} class="link {active ? 'bg-brand-50 text-brand-700 font-bold' : ''}">
						<Icon size={20} aria-hidden="true" class="shrink-0" />{link.label}
						{#if link.href === `${base}/admin/sports`}<CountBadge count={sportsToReview} />{/if}
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<dialog bind:this={sheet} aria-label="Menu" onclick={(e) => e.target === sheet && sheet?.close()} class="sheet bg-surface text-gray-800 safe-area-bottom">
	<div class="p-3">
		{@render group('manage', L('Beheer', 'Manage'), manageLinks())}
		{@render group('insight', L('Alleen voor beheerders', 'Only for managers'), insightLinks())}
		{#if error}<p role="alert" class="mb-2 px-3 font-medium text-danger-700">{error}</p>{/if}
		<div class="grid grid-cols-2 gap-2">
			<button type="button" onclick={toggleLocale} class="btn btn-quiet btn-sm min-h-11"><Languages size={20} aria-hidden="true" />{getLocale() === 'nl' ? 'English' : 'Nederlands'}</button>
			<button type="button" onclick={toggleDarkMode} class="btn btn-quiet btn-sm min-h-11">
				{#if darkMode}<Sun size={20} aria-hidden="true" />{:else}<Moon size={20} aria-hidden="true" />{/if}
				{darkMode ? L('Licht', 'Light') : L('Donker', 'Dark')}
			</button>
			<button type="button" onclick={loadLatest} class="btn btn-quiet btn-sm min-h-11"><RefreshCw size={20} aria-hidden="true" />{L('Nieuwste versie', 'Newest version')}</button>
			<button type="button" onclick={leave} class="btn btn-quiet btn-sm min-h-11"><LogOut size={20} aria-hidden="true" />{getT().log.logout}</button>
		</div>
		<button type="button" onclick={() => sheet?.close()} class="btn w-full mt-2">{L('Sluiten', 'Close')}</button>
	</div>
</dialog>

<style>
	.link {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		padding: 0.25rem 0.75rem;
		border-radius: 0.5rem;
		font-weight: 500;
		line-height: 1.2;
	}
	.link:hover {
		background: var(--color-brand-50);
	}
	.sheet {
		width: 100%;
		max-width: 36rem;
		max-height: 92dvh;
		margin: auto auto 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		border-radius: 1rem 1rem 0 0;
	}
	/* Wide screens: below the button in the bar */
	@media (min-width: 64rem) {
		.sheet {
			width: 26rem;
			margin: 3.5rem max(1rem, calc(50vw - 28rem)) auto auto;
			border-radius: 0.75rem;
		}
	}
	.sheet[open] {
		animation: rise 0.22s ease-out;
	}
	.sheet::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
	@keyframes rise {
		from {
			transform: translateY(2rem);
			opacity: 0;
		}
	}
</style>
