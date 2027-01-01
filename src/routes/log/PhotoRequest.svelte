<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import PhotoInput from '$lib/components/PhotoInput.svelte';
	import { L } from '$lib/stores/locale.svelte';

	interface Props {
		request: { id: number; rejected: boolean; reason: string | null };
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
		// 409: it was settled in the meantime, so the refreshed page no longer asks for it
		if (res?.ok || res?.status === 409) await invalidateAll();
		else error = L('De foto is niet verstuurd. Controleer je internet en probeer het opnieuw.', 'The photo was not sent. Check your internet and try again.');
		busy = false;
	}
</script>

<form onsubmit={send} class="card border-2 border-danger-600 p-4 sm:p-6">
	<h2 class="text-lg font-bold">{request.rejected ? L('Er is een nieuwe foto nodig', 'A new photo is needed') : L('Er ontbreekt nog een foto', 'A photo is still missing')}</h2>
	<p class="mt-1">{label}, {date}</p>
	{#if request.reason}<p class="mt-2 rounded-lg bg-danger-50 text-danger-800 px-3 py-2">{request.reason}</p>{/if}
	<div class="mt-4"><PhotoInput bind:photo label={L('Nieuwe foto', 'New photo')} /></div>
	<button type="submit" disabled={busy || !photo} class="btn btn-solid w-full mt-3">{busy ? L('Versturen…', 'Sending…') : L('Foto versturen', 'Send photo')}</button>
	{#if error}<p role="alert" class="mt-2 text-danger-700 font-medium">{error}</p>{/if}
</form>
