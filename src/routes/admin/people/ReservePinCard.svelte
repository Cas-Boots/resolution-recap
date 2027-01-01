<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import { L } from '#lib/stores/locale.svelte.ts';

	let pin = $state('');
	let busy = $state(false);
	let message = $state<{ ok: boolean; text: string } | null>(null);

	async function change(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		const { ok, status } = await callApi('reserve-pin', 'PUT', { newPin: pin });
		if (ok) pin = '';
		message = {
			ok,
			text: ok
				? L('De reserve-PIN is gewijzigd. De oude werkt niet meer.', 'The reserve PIN has been changed. The old one no longer works.')
				: status === 409
					? L('Deze PIN is al in gebruik. Kies een andere.', 'This PIN is already in use. Choose another one.')
					: L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That failed. Check your internet and try again.')
		};
		busy = false;
	}
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Reserve-PIN', 'Reserve PIN')}</h2>
	<p class="mt-2 text-sm text-gray-700">
		{L(
			'Voor als geen enkele beheerder meer kan inloggen. Wie deze PIN heeft, kan alles beheren, dus bewaar hem goed. De oude PIN’s van de tracker en de admin werken zo ook nog, tot je hier een nieuwe kiest.',
			'For when no manager can log in anymore. Whoever has this PIN can manage everything, so keep it safe. The old tracker and admin PINs still work this way too, until you choose a new one here.'
		)}
	</p>
	<form onsubmit={change} class="mt-3">
		<label for="reserve-pin" class="text-sm font-medium">{L('Nieuwe reserve-PIN, minstens 4 tekens', 'New reserve PIN, at least 4 characters')}</label>
		<div class="mt-1 flex gap-2 max-w-md">
			<input id="reserve-pin" type="password" autocomplete="new-password" bind:value={pin} minlength="4" class="field min-w-0" />
			<button type="submit" disabled={busy || pin.length < 4} class="btn btn-quiet">{L('Wijzigen', 'Change')}</button>
		</div>
		{#if message}<p role={message.ok ? 'status' : 'alert'} class="mt-2 text-sm {message.ok ? 'text-brand-700' : 'text-danger-600'}">{message.text}</p>{/if}
	</form>
</section>
