<script lang="ts">
	import { base } from '$app/paths';
	import { isEasyPin } from '$lib/seasonRules';
	import { L } from '$lib/stores/locale.svelte';

	let open = $state(false);
	let pin = $state('');
	let busy = $state(false);
	let saved = $state(false);
	let error = $state('');
	const valid = $derived(/^\d{6}$/.test(pin.trim()));

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!valid) return;
		if (isEasyPin(pin.trim())) {
			error = L('Deze PIN is te makkelijk te raden. Kies een andere.', 'This PIN is too easy to guess. Choose another.');
			return;
		}
		busy = true;
		error = '';
		try {
			const res = await fetch(`${base}/api/pin`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ newPin: pin.trim() })
			});
			if (res.ok) {
				saved = true;
				open = false;
				pin = '';
			} else if (res.status === 409) {
				error = L('Deze PIN kun je niet gebruiken. Kies een andere.', 'You can’t use this PIN. Choose another.');
			} else if (res.status === 429) {
				error = L('Te vaak geprobeerd. Wacht 15 minuten en probeer het opnieuw.', 'Too many attempts. Wait 15 minutes and try again.');
			} else {
				error = L('De PIN is niet gewijzigd. Probeer het opnieuw.', 'The PIN was not changed. Try again.');
			}
		} catch {
			error = L('Geen verbinding. Controleer je internet en probeer het opnieuw.', 'No connection. Check your internet and try again.');
		}
		busy = false;
	}
</script>

<section class="card p-4 sm:p-6">
	<h2 class="text-lg font-bold">{L('Je PIN', 'Your PIN')}</h2>
	<p class="mt-1 text-gray-600">{L('Hiermee log je in op een ander toestel. PIN kwijt? Kies dan een nieuwe.', 'You log in with it on another device. Lost your PIN? Choose a new one.')}</p>
	{#if open}
		<form onsubmit={save} class="mt-4">
			<label for="new-pin" class="block font-semibold mb-2">{L('Nieuwe PIN van 6 cijfers', 'New 6-digit PIN')}</label>
			<div class="flex flex-wrap gap-2">
				<input
					id="new-pin"
					type="text"
					inputmode="numeric"
					autocomplete="off"
					maxlength="6"
					required
					bind:value={pin}
					aria-invalid={error ? true : undefined}
					aria-describedby="pin-hint"
					class="field score !w-44 h-14 text-3xl text-center"
				/>
				<button type="submit" disabled={busy || !valid} class="btn btn-solid h-14 flex-1 sm:flex-none">{busy ? L('Opslaan…', 'Saving…') : L('PIN opslaan', 'Save PIN')}</button>
			</div>
			<p id="pin-hint" class="mt-2 text-gray-600">{L('Op andere toestellen moet je daarna opnieuw inloggen.', 'On other devices you have to log in again afterwards.')}</p>
			{#if error}<p role="alert" class="mt-2 text-danger-700 font-medium">{error}</p>{/if}
			<button type="button" class="btn btn-quiet mt-3" onclick={() => { open = false; pin = ''; error = ''; }}>{L('Annuleren', 'Cancel')}</button>
		</form>
	{:else}
		<button type="button" class="btn btn-quiet mt-3" onclick={() => { open = true; saved = false; }}>{L('PIN wijzigen', 'Change PIN')}</button>
	{/if}
	<p role="status" class="empty:hidden mt-3 font-semibold text-brand-700">{saved ? L('Je nieuwe PIN werkt vanaf nu.', 'Your new PIN works from now on.') : ''}</p>
</section>
