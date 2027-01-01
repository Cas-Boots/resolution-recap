<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import SeasonSwitcher from './SeasonSwitcher.svelte';

	interface Props {
		title: string;
		subtitle?: string;
		/** The person this page is about: their photo or emoji goes before the title */
		person?: { name: string; emoji?: string | null };
		/** Buttons next to the title. They sit on green: use .on-field */
		actions?: Snippet;
		/** Anything below the title, still on the green field */
		children?: Snippet;
		/** Hide the season menu on pages that do not depend on a season */
		seasonMenu?: boolean;
	}

	let { title, subtitle, person, actions, children, seasonMenu = true }: Props = $props();

	const seasonSwitch = $derived(page.data.seasonSwitch);
</script>

<svelte:head><title>{title} | Recap</title></svelte:head>

<header class="page-header text-white print:hidden">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-3">
		<div class="min-w-0 flex-1 basis-40">
			<h1 class="text-[1.75rem] sm:text-4xl font-extrabold leading-tight break-words {person ? 'flex items-center gap-3' : ''}">
				{#if person}<Avatar name={person.name} emoji={person.emoji} size="3.5rem" />{/if}
				<span class="min-w-0">{title}</span>
			</h1>
			{#if subtitle}<p class="mt-1 text-white/85 max-w-prose">{subtitle}</p>{/if}
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{@render actions?.()}
			{#if seasonMenu && seasonSwitch && seasonSwitch.seasons.length > 1}
				<SeasonSwitcher {...seasonSwitch} />
			{/if}
		</div>
	</div>
	{@render children?.()}
</header>

<style>
	/* The field runs edge to edge; the chalk line closes it off */
	.page-header {
		margin: -1rem calc(50% - 50vw) 1.25rem;
		padding: calc(1.25rem + env(safe-area-inset-top)) calc(50vw - 50%) 1.25rem;
		background: var(--color-field);
		border-bottom: 3px solid rgb(255 255 255 / 0.85);
	}
	.page-header :global(.on-field) {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		padding: 0.25rem 0.85rem;
		border: 1px solid rgb(255 255 255 / 0.45);
		border-radius: 0.5rem;
		color: #fff;
		font-weight: 600;
		font-size: 0.9375rem;
	}
	.page-header :global(.on-field:hover) {
		background: rgb(255 255 255 / 0.14);
	}
</style>
