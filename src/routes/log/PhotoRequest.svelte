<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import PhotoInput from '$lib/components/PhotoInput.svelte';
	import { L } from '$lib/stores/locale.svelte';

	interface Props {
		request: { id: number };
		label: string;
		date: string;
	}
	let { request, label, date }: Props = $props();

	let photo = $state<string | null>(null);
	let busy = $state(false);
	let error = $state('');

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (!photo) return;
		busy = true;
		error = '';
		const res = await fetch(`${base}/api/entries/${request.id}/photo`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ photo })
		}).catch(() => null);
		if (res?.ok) await invalidateAll();
		else error = L('De foto is niet verstuurd. Controleer je internet en probeer het opnieuw.', 'The photo was not sent. Check your internet and try again.');
		busy = false;
	}
</script>

<form onsubmit={send} class="card border-2 border-danger-600 p-4 sm:p-6">
	<h2 class="text-lg font-bold">{L('Er ontbreekt nog een foto', 'A photo is still missing')}</h2>
	<p class="mt-1">{label}, {date}</p>
	<div class="mt-4"><PhotoInput bind:photo label={L('Foto', 'Photo')} /></div>
	<button type="submit" disabled={busy || !photo} class="btn btn-solid w-full mt-3">{busy ? L('Versturen…', 'Sending…') : L('Foto versturen', 'Send photo')}</button>
	{#if error}<p role="alert" class="mt-2 text-danger-700 font-medium">{error}</p>{/if}
</form>
