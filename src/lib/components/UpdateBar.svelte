<script lang="ts">
	import { onMount } from 'svelte';
	import { updated } from '$app/state';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { loadLatest, watchForUpdates } from '#lib/update.ts';

	let busy = $state(false);

	onMount(watchForUpdates);

	function load() {
		busy = true;
		void loadLatest();
	}
</script>

<div role="status">
	{#if updated.current}
		<div class="flex items-center justify-between gap-3 border-b bg-surface px-4 py-2 text-gray-900 print:hidden">
			<p class="font-semibold">{L('Er is een nieuwe versie', 'There is a new version')}</p>
			<button type="button" disabled={busy} onclick={load} class="btn btn-solid shrink-0">{busy ? L('Even wachten…', 'One moment…') : L('Vernieuwen', 'Update')}</button>
		</div>
	{/if}
</div>
