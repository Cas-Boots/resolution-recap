<script lang="ts">
	import '../app.css';
	import PinOverlay from '$lib/components/PinOverlay.svelte';
	import Navigation from '$lib/components/Navigation.svelte';
	import SeasonSwitcher from '$lib/components/SeasonSwitcher.svelte';
	import { getT, toggleLocale } from '$lib/stores/locale.svelte';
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

	async function logoutParticipant() {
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

<svelte:head>
	<meta name="theme-color" content="#6366f1" />
</svelte:head>

{#if !role}
	<PinOverlay onSuccess={handleAuthSuccess} />
{:else}
	<div class="min-h-screen flex flex-col">
		<!-- Navigation loading bar -->
		{#if isNavigating}
			<div class="fixed top-0 left-0 right-0 z-50 h-1 bg-indigo-100 dark:bg-indigo-900 overflow-hidden">
				<div class="h-full bg-indigo-500 animate-loading-bar"></div>
			</div>
		{/if}
		
		{#if role === 'participant'}
			<header class="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
				<div class="max-w-4xl mx-auto px-4 h-14 flex items-center gap-2 text-gray-700 dark:text-gray-200">
					<span class="font-bold flex-1">🎯 Recap</span>
					<button onclick={toggleLocale} class="p-2" aria-label={t.log.switchLanguage}>{t.log.languageFlag}</button>
					<button onclick={logoutParticipant} class="p-2 text-sm underline">{t.log.logout}</button>
				</div>
			</header>
		{:else}
			<Navigation {role} onLogout={handleLogout} />
		{/if}
		<CelebrationToaster />
		<main class="flex-1 p-4 max-w-4xl mx-auto w-full pb-20 md:pb-4">
			{#if data.seasonSwitch && data.seasonSwitch.seasons.length > 1}
				<SeasonSwitcher {...data.seasonSwitch} />
			{/if}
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
