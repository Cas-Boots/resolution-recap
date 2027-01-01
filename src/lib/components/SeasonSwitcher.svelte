<script lang="ts">
	import { base } from '$app/paths';
	import { getT, L } from '$lib/stores/locale.svelte';

	interface Props {
		seasons: { id: number; year: number; name: string }[];
		viewedId: number | null;
		activeId: number | null;
	}

	let { seasons, viewedId, activeId }: Props = $props();

	const t = $derived(getT());
	const viewingOther = $derived(viewedId !== activeId);
	const activeYear = $derived(seasons.find((s) => s.id === activeId)?.year);

	async function view(seasonId: number) {
		const res = await fetch(`${base}/api/view-season`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ seasonId })
		});
		// Full reload: several pages keep season data in local state
		if (res.ok) location.reload();
	}
</script>

<select
	value={viewedId}
	onchange={(e) => view(Number(e.currentTarget.value))}
	aria-label={t.log.season}
	class="season-select"
	class:past={viewingOther}
>
	{#each seasons as season}
		<option value={season.id}>{season.year}</option>
	{/each}
</select>
{#if viewingOther && activeId !== null}
	<button type="button" onclick={() => view(activeId)} class="on-field">
		{L('Terug naar', 'Back to')}
		{activeYear}
	</button>
{/if}

<style>
	.season-select {
		min-height: 2.75rem;
		padding: 0.25rem 0.5rem 0.25rem 0.85rem;
		border: 1px solid rgb(255 255 255 / 0.45);
		border-radius: 0.5rem;
		background: transparent;
		color: #fff;
		font-weight: 800;
		font-stretch: 115%;
	}
	.season-select.past {
		background: var(--color-gold);
		border-color: var(--color-gold);
		color: var(--color-gold-ink);
	}
	.season-select option {
		background: var(--color-surface);
		color: var(--color-gray-900);
	}
</style>
