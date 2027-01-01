<script lang="ts">
	import { base } from '$app/paths';
	import { getT } from '$lib/stores/locale.svelte';

	interface Props {
		seasons: { id: number; year: number; name: string }[];
		viewedId: number | null;
		activeId: number | null;
	}

	let { seasons, viewedId, activeId }: Props = $props();

	const t = $derived(getT());
	const viewingOther = $derived(viewedId !== activeId);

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

<div
	class="mb-4 flex flex-wrap items-center gap-2 text-sm print:hidden {viewingOther
		? 'bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-amber-800 dark:text-amber-200'
		: 'justify-end text-white'}"
>
	<label for="view-season">📅 {viewingOther ? t.log.viewingPast : t.log.season}</label>
	<select
		id="view-season"
		value={viewedId}
		onchange={(e) => view(Number(e.currentTarget.value))}
		class="px-2 py-1 border rounded-lg bg-white dark:bg-gray-700 text-gray-800 dark:text-white dark:border-gray-600"
	>
		{#each seasons as season}
			<option value={season.id}>{season.year}</option>
		{/each}
	</select>
	{#if viewingOther && activeId !== null}
		<button type="button" onclick={() => view(activeId)} class="ml-auto font-medium underline">
			{t.log.backToActive}
		</button>
	{/if}
</div>
