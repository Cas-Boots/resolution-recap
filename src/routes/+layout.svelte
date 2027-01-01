<script lang="ts">
	import '../app.css';
	import PinOverlay from '$lib/components/PinOverlay.svelte';
	import UpdateBar from '$lib/components/UpdateBar.svelte';
	import MainMenu from '$lib/components/MainMenu.svelte';
	import { menuLinks } from '$lib/menuLinks';
	import Menu from '@lucide/svelte/icons/menu';
	import Navigation from '$lib/components/Navigation.svelte';
	import { L, setServerLocale } from '$lib/stores/locale.svelte';
	import { browser } from '$app/environment';
	import type { Role } from '$lib/seasonRules';
	import CelebrationToaster from '$lib/components/CelebrationToaster.svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { navigating } from '$app/stores';

	interface Props {
		data: import('./$types').LayoutData;
		children: import('svelte').Snippet;
	}

	let { data, children }: Props = $props();

	if (!browser) setServerLocale(data.locale);

	// We intentionally capture initial role and update it locally on auth changes
	const initialRole = data.role;
	let role = $state<Role | undefined>(initialRole);
	let isNavigating = $state(false);
	let roleRedirectInFlight = $state(false);

	$effect(() => {
		role = data.role;
	});

	// Subscribe to navigating store
	$effect(() => {
		const unsubscribe = navigating.subscribe(nav => {
			isNavigating = nav !== null;
		});
		return unsubscribe;
	});

	async function handleAuthSuccess(newRole: Role) {
		if (newRole === 'participant') {
			location.href = `${base}/log`;
			return;
		}
		await invalidateAll();
		role = newRole;
		void ensureRolePath(newRole, page.url.pathname);
	}

	// A dot on "Feed" until the newest photo of somebody else has been seen on this phone
	const SEEN = 'feed-seen';
	let feedSeen = $state(Infinity);
	$effect(() => {
		const latest = Math.max(data.latestFeedId, ...(page.data.posts ?? []).map((p: { id: number }) => p.id));
		try {
			if (page.route.id === '/feed') localStorage.setItem(SEEN, String(latest));
			feedSeen = Number(localStorage.getItem(SEEN) ?? 0);
		} catch {
			// Private mode: no dot then
		}
	});
	// With a person's login everybody has the same app. Who manages the group also gets the menu.
	const self = $derived(role === 'participant' || data.otherLogins.some((l) => l.role === 'participant'));
	const manages = $derived(role !== 'participant' || data.otherLogins.length > 0);
	const attention = $derived<Record<string, number>>({
		[`${base}/admin/sports`]: data.sportsToReview,
		[`${base}/settings`]: data.photoBackupFailed ? 1 : 0
	});
	const needsAttention = $derived(Object.values(attention).some((n) => n > 0));
	let menu: MainMenu | undefined = $state();
	const participantLinks = $derived([
		...menuLinks('participant').main.map(({ href, label }) => ({ href, label, dot: href === `${base}/feed` && data.latestFeedId > feedSeen })),
		...(data.keepsBoardGames ? [{ href: `${base}/boardgames`, label: L('Spellen', 'Games'), dot: false }] : [])
	]);

	function handleLogout() {
		role = undefined;
	}

	async function ensureRolePath(currentRole: Role, currentPath: string): Promise<void> {
		// The server keeps participants on their own page
		if (currentRole === 'participant' || roleRedirectInFlight) return;

		const adminPath = `${base}/admin`;
		const trackerPath = `${base}/`;
		const isAdminPath = currentPath === adminPath || currentPath.startsWith(`${adminPath}/`);
		const isPersonPath = currentPath.startsWith(`${base}/person/`);

		if (currentRole === 'admin' && !isAdminPath && !isPersonPath) {
			roleRedirectInFlight = true;
			try {
				await goto(adminPath);
			} finally {
				roleRedirectInFlight = false;
			}
			return;
		}

		if (currentRole === 'tracker' && isAdminPath) {
			roleRedirectInFlight = true;
			try {
				await goto(trackerPath);
			} finally {
				roleRedirectInFlight = false;
			}
		}
	}

	// Check if current path is allowed for role
	$effect(() => {
		if (role) {
			void ensureRolePath(role, page.url.pathname);
		}
	});
</script>

{#if !self || page.route.id === '/join/[token]'}
	<div class="sticky top-0 z-40"><UpdateBar /></div>
{/if}
{#if page.route.id === '/join/[token]'}
	{@render children()}
{:else if !role}
	<PinOverlay onSuccess={handleAuthSuccess} />
{:else}
	<div class="min-h-dvh flex flex-col overflow-x-clip">
		<!-- Navigation loading bar -->
		{#if isNavigating}
			<div class="fixed top-0 left-0 right-0 z-50 h-1 bg-field overflow-hidden">
				<div class="h-full bg-gold animate-loading-bar"></div>
			</div>
		{/if}
		
		{#if self}
			<header class="sticky top-0 z-30 bg-field text-white border-b border-white/25">
				<div class="max-w-4xl mx-auto px-3 min-[375px]:px-4 flex items-center gap-1 pt-[env(safe-area-inset-top)]">
					<nav aria-label={L('Hoofdmenu', 'Main menu')} class="flex flex-1 {data.keepsBoardGames ? 'justify-between sm:justify-start sm:gap-6' : 'gap-4 min-[375px]:gap-6'}">
						{#each participantLinks as link}
							{@const current = role === 'participant' && page.url.pathname === link.href}
							<a
								href={link.href}
								data-sveltekit-reload={role !== 'participant' ? true : undefined}
								aria-current={current ? 'page' : undefined}
								class="relative flex min-h-12 items-center border-b-4 {data.keepsBoardGames ? 'text-[0.9375rem] min-[375px]:text-base sm:text-lg' : 'min-[375px]:text-lg'} {current ? 'border-gold font-extrabold' : 'border-transparent font-semibold text-white/85'}"
							>
								{link.label}
								{#if link.dot}<span class="absolute -right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-gold"><span class="sr-only">{L('nieuwe foto’s', 'new photos')}</span></span>{/if}
							</a>
						{/each}
					</nav>
					{#if manages}
						<button type="button" onclick={() => menu?.open()} aria-haspopup="dialog" class="relative -mr-2 flex min-h-12 min-w-11 shrink-0 items-center justify-center gap-2 border-b-4 {role !== 'participant' ? 'border-gold' : 'border-transparent'} font-semibold">
							<Menu size={24} aria-hidden="true" /><span class="max-sm:sr-only">Menu</span>
							{#if needsAttention}<span class="absolute right-1 top-2.5 h-2.5 w-2.5 rounded-full bg-gold"><span class="sr-only">{L('er is iets te bekijken', 'something needs a look')}</span></span>{/if}
						</button>
					{/if}
				</div>
				<UpdateBar />
			</header>
			{#if manages}<MainMenu bind:this={menu} {role} otherLogins={data.otherLogins} onLogout={handleLogout} {attention} />{/if}
		{:else if role !== 'participant'}
			<Navigation {role} {attention} otherLogins={data.otherLogins} onLogout={handleLogout} />
		{/if}
		<CelebrationToaster />
		<main class="flex-1 p-4 max-w-4xl mx-auto w-full pb-28 lg:pb-10">
			{@render children()}
		</main>
	</div>
{/if}

<style>
	@keyframes loading-bar {
		0% {
			width: 0%;
			margin-left: 0%;
		}
		50% {
			width: 60%;
			margin-left: 20%;
		}
		100% {
			width: 0%;
			margin-left: 100%;
		}
	}
	
	.animate-loading-bar {
		animation: loading-bar 1.5s ease-in-out infinite;
	}
</style>
