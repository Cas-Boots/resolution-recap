<script lang="ts">
	import '../app.css';
	import PinOverlay from '$lib/components/PinOverlay.svelte';
	import Navigation from '$lib/components/Navigation.svelte';
	import { LogOut } from '@lucide/svelte';
	import { disablePush } from '$lib/push';
	import { getT, L, setServerLocale, toggleLocale } from '$lib/stores/locale.svelte';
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

	const t = $derived(getT());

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
	const participantLinks = $derived([
		{ href: `${base}/log`, label: L('Loggen', 'Log'), dot: false },
		{ href: `${base}/feed`, label: 'Feed', dot: data.latestFeedId > feedSeen },
		...(data.keepsBoardGames ? [{ href: `${base}/boardgames`, label: L('Spellen', 'Games'), dot: false }] : [])
	]);

	async function logoutParticipant() {
		await disablePush().catch(() => {});
		const res = await fetch(`${base}/api/auth`, { method: 'DELETE' });
		if (res.ok) handleLogout();
	}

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
		
		{#if role === 'participant'}
			<header class="bg-field text-white border-b border-white/25">
				<div class="max-w-4xl mx-auto px-4 flex items-center gap-1 pt-[env(safe-area-inset-top)]">
					<nav aria-label={L('Hoofdmenu', 'Main menu')} class="flex flex-1 gap-4">
						{#each participantLinks as link}
							<a
								href={link.href}
								aria-current={page.url.pathname === link.href ? 'page' : undefined}
								class="relative flex min-h-12 items-center border-b-4 text-lg {page.url.pathname === link.href ? 'border-gold font-extrabold' : 'border-transparent font-semibold text-white/85'}"
							>
								{link.label}
								{#if link.dot}<span class="absolute -right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-gold"><span class="sr-only">{L('nieuwe foto’s', 'new photos')}</span></span>{/if}
							</a>
						{/each}
					</nav>
					{#if data.keepsBoardGames}
						<!-- A third link leaves no room for words on a small phone -->
						<button onclick={toggleLocale} aria-label={t.log.switchLanguage} class="min-h-11 min-w-11 text-sm font-semibold">{L('EN', 'NL')}</button>
						<button onclick={logoutParticipant} aria-label={t.log.logout} class="-mr-2 flex min-h-11 min-w-11 items-center justify-center"><LogOut size={20} aria-hidden="true" /></button>
					{:else}
						<button onclick={toggleLocale} class="min-h-11 px-2 text-sm font-semibold">{t.log.switchLanguage}</button>
						<button onclick={logoutParticipant} class="min-h-11 pl-2 text-sm font-semibold">{t.log.logout}</button>
					{/if}
				</div>
			</header>
		{:else}
			<Navigation {role} proofToReview={data.proofToReview} sportsToReview={data.sportsToReview} onLogout={handleLogout} />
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
