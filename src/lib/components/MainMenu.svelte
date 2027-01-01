<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { switchLogin, type Login } from '$lib/logins';
	import { menuLinks, type MenuLink } from '$lib/menuLinks';
	import { disablePush } from '$lib/push';
	import type { Role } from '$lib/seasonRules';
	import { getLocale, getT, L, toggleLocale } from '$lib/stores/locale.svelte';
	import { loadLatest } from '$lib/update';
	import LogOut from '@lucide/svelte/icons/log-out';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';
	import Languages from '@lucide/svelte/icons/languages';

	/** The same menu for every role. Pages of another login are one tap away: that switches first. */
	let { role, otherLogins, onLogout }: { role: Role; otherLogins: Login[]; onLogout: () => void } = $props();

	const t = $derived(getT());
	let sheet: HTMLDialogElement | undefined = $state();
	let darkMode = $state(false);
	let busy = $state(false);
	let error = $state('');

	const ORDER: Role[] = ['participant', 'tracker', 'admin'];
	const groups = $derived(
		[...otherLogins].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role)).map((login) => {
			const { main, more } = menuLinks(login.role);
			return { login, title: title(login), links: [...main, ...more] };
		})
	);
	const own = $derived(menuLinks(role).more);

	// app.html already set the class before the first paint
	onMount(() => {
		darkMode = document.documentElement.classList.contains('dark');
	});

	export function open() {
		error = '';
		sheet?.showModal();
	}

	function title(login: Login): string {
		if (login.role === 'participant') return login.name ?? L('Jezelf', 'Yourself');
		return login.role === 'tracker' ? 'Tracker' : L('Beheer', 'Admin');
	}

	function isActive(href: string): boolean {
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}

	async function goAs(login: Login, link: MenuLink) {
		busy = true;
		error = '';
		const result = await switchLogin(login.role, link.href);
		if (result === 'ok') return;
		busy = false;
		error =
			result === 'refused'
				? L('Deze login werkt niet meer. Log opnieuw in met de PIN.', 'This login no longer works. Log in again with the PIN.')
				: L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That failed. Check your internet and try again.');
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

	async function logout() {
		error = '';
		await disablePush().catch(() => {});
		const res = await fetch(`${base}/api/auth`, { method: 'DELETE' }).catch(() => null);
		if (res?.ok) {
			sheet?.close();
			onLogout();
		} else error = L('Uitloggen is niet gelukt. Controleer je internet.', 'Logging out failed. Check your internet.');
	}
</script>

<dialog
	bind:this={sheet}
	aria-label="Menu"
	onclick={(e) => e.target === sheet && sheet?.close()}
	class="sheet bg-surface text-gray-800 safe-area-bottom"
>
	<div class="p-3">
		{#if own.length > 0}
			<!-- On a wide screen these are in the bar -->
			<ul class="links lg:hidden">
				{#each own as link (link.href)}
					{@const Icon = link.icon}
					<li>
						<a href={link.href} onclick={() => sheet?.close()} aria-current={isActive(link.href) ? 'page' : undefined} class="link {isActive(link.href) ? 'bg-brand-50 text-brand-700 font-bold' : ''}">
							<Icon size={20} aria-hidden="true" />{link.label}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#each groups as group, i (group.login.role)}
			<section aria-labelledby="menu-{group.login.role}" class={i > 0 ? 'mt-3 pt-3 border-t border-gray-200' : own.length > 0 ? 'max-lg:mt-3 max-lg:pt-3 max-lg:border-t border-gray-200' : ''}>
				<h2 id="menu-{group.login.role}" class="px-3 pb-1 font-extrabold">{group.title}</h2>
				<ul class="links">
					{#each group.links as link (link.href)}
						{@const Icon = link.icon}
						<li>
							<button type="button" disabled={busy} onclick={() => goAs(group.login, link)} class="link">
								<Icon size={20} aria-hidden="true" />{link.label}
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		{#if error}<p role="alert" class="mt-2 px-3 font-medium text-danger-700">{error}</p>{/if}
		<div class="prefs grid grid-cols-2 gap-2">
			<button type="button" onclick={toggleLocale} class="btn btn-quiet btn-sm min-h-11"><Languages size={20} aria-hidden="true" />{getLocale() === 'nl' ? 'English' : 'Nederlands'}</button>
			<button type="button" onclick={toggleDarkMode} class="btn btn-quiet btn-sm min-h-11">
				{#if darkMode}<Sun size={20} aria-hidden="true" />{:else}<Moon size={20} aria-hidden="true" />{/if}
				{darkMode ? L('Licht', 'Light') : L('Donker', 'Dark')}
			</button>
			<button type="button" onclick={loadLatest} class="btn btn-quiet btn-sm min-h-11"><RefreshCw size={20} aria-hidden="true" />{L('Nieuwste versie', 'Newest version')}</button>
			<button type="button" onclick={logout} class="btn btn-quiet btn-sm min-h-11"><LogOut size={20} aria-hidden="true" />{t.log.logout}</button>
		</div>
		<button type="button" onclick={() => sheet?.close()} class="btn w-full mt-2">{L('Sluiten', 'Close')}</button>
	</div>
</dialog>

<style>
	.links {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		column-gap: 0.5rem;
	}
	@media (min-width: 64rem) {
		.links:global(.lg\:hidden) {
			display: none;
		}
	}
	.link {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 2.75rem;
		padding: 0 0.75rem;
		border-radius: 0.5rem;
		text-align: left;
		font-weight: 500;
	}
	.link:hover {
		background: var(--color-brand-50);
	}
	.prefs:not(:first-child) {
		margin-top: 0.75rem;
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
			margin: 3.75rem max(1rem, calc(50vw - 36rem)) auto auto;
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
