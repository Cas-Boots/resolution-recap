<script lang="ts">
	import '../app.css';
	import { browser } from '$app/environment';
	import { navigating, page } from '$app/state';
	import CelebrationToaster from '$lib/components/CelebrationToaster.svelte';
	import Navigation from '$lib/components/Navigation.svelte';
	import PinOverlay from '$lib/components/PinOverlay.svelte';
	import UpdateBar from '$lib/components/UpdateBar.svelte';
	import { setServerLocale } from '$lib/stores/locale.svelte';

	interface Props {
		data: import('./$types').LayoutData;
		children: import('svelte').Snippet;
	}

	let { data, children }: Props = $props();

	if (!browser) setServerLocale(data.locale);

	// The only page that is also for people without a login
	const joining = $derived(page.route.id === '/join/[token]');
</script>

{#if joining || !data.me}
	<div class="sticky top-0 z-40"><UpdateBar /></div>
	{#if joining}{@render children()}{:else}<PinOverlay />{/if}
{:else}
	<div class="min-h-dvh flex flex-col overflow-x-clip">
		{#if navigating.to}
			<div class="fixed top-0 left-0 right-0 z-50 h-1 bg-field overflow-hidden">
				<div class="h-full bg-gold animate-loading-bar"></div>
			</div>
		{/if}
		<Navigation me={data.me} latestFeedId={data.latestFeedId} sportsToReview={data.sportsToReview} />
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
