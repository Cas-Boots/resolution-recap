<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import type { PageData } from './$types';
	import { callApi } from '#lib/api.ts';

	let { data }: { data: PageData } = $props();

	let busy = $state(false);
	let error = $state('');

	const active = $derived(data.people.filter((p) => p.is_active));
	const joined = $derived(active.filter((p) => data.personIdsWithPin.includes(p.id)).length);
	const url = $derived(data.inviteToken ? `${page.url.origin}${resolve(`join/${data.inviteToken}`)}` : null);
	const message = $derived(
		[
			L('Doe mee met Recap! Open de link, tik op je naam en kies je sportdoel.', 'Join Recap! Open the link, tap your name and choose your sporting goal.'),
			'',
			url
		].join('\n')
	);

	async function change(method: 'POST' | 'DELETE') {
		if (data.inviteToken) {
			const question =
				method === 'POST'
					? L('Een nieuwe link maken? De oude link werkt dan niet meer. Wie al meedoet, merkt er niets van.', 'Make a new link? The old link stops working. People who already joined are not affected.')
					: L('De link uitzetten? Wie al meedoet, merkt er niets van.', 'Turn the link off? People who already joined are not affected.');
			if (!confirm(question)) return;
		}
		busy = true;
		error = '';
		const { ok } = await callApi('invite', method);
		if (ok) await refreshAll();
		else error = L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That didn’t work. Check your internet and try again.');
		busy = false;
	}
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Iedereen uitnodigen', 'Invite everyone')}</h2>
	<p class="mt-2 text-sm text-gray-700">
		{L('Zet één link in de groepsapp. Iedereen tikt op de eigen naam en is meteen ingelogd.', 'Put one link in the group chat. Everyone taps their own name and is logged in right away.')}
	</p>
	<p class="mt-1 text-sm font-semibold">{L(`${joined} van de ${active.length} doen mee`, `${joined} of ${active.length} have joined`)}</p>

	{#if url}
		<p class="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-sm break-all select-all">{url}</p>
		<div class="mt-3 flex flex-wrap gap-2">
			<a href="https://wa.me/?text={encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer" class="btn btn-solid">{L('Verstuur via WhatsApp', 'Send via WhatsApp')}</a>
			<ShareButton text={message} variant="copy" />
		</div>
		<p class="mt-4 text-sm text-gray-700">
			{L('Wie de link heeft, kan een naam zonder PIN kiezen. Doet iedereen mee? Zet de link dan uit.', 'Anyone with the link can choose a name without a PIN. Has everyone joined? Then turn the link off.')}
		</p>
		<div class="mt-2 flex flex-wrap gap-2">
			<button type="button" disabled={busy} onclick={() => change('DELETE')} class="btn btn-quiet">{L('Link uitzetten', 'Turn link off')}</button>
			<button type="button" disabled={busy} onclick={() => change('POST')} class="btn btn-quiet">{L('Nieuwe link', 'New link')}</button>
		</div>
	{:else}
		<button type="button" disabled={busy} onclick={() => change('POST')} class="btn btn-solid mt-3">{L('Uitnodigingslink maken', 'Make invite link')}</button>
	{/if}
	{#if error}<p role="alert" class="mt-3 text-sm text-danger-600">{error}</p>{/if}
</section>
