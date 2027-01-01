<script lang="ts">
	import { page } from '$app/state';
	import { addLogin, type Login } from '$lib/logins';
	import { L } from '$lib/stores/locale.svelte';

	let open = $state(false);
	let pin = $state('');
	let busy = $state(false);
	let error = $state('');

	const self = $derived(page.data.role === 'participant');
	// Nothing left to add
	const others = $derived(page.data.otherLogins as Login[]);
	const done = $derived(self ? others.length === 2 : others.some((l) => l.role === 'participant'));

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (!pin.trim()) return;
		busy = true;
		error = '';
		const result = await addLogin(pin.trim());
		if (result === 'ok') return;
		error =
			result === 'refused'
				? L('Deze PIN klopt niet. Kijk hem na en probeer het opnieuw.', 'This PIN is wrong. Check it and try again.')
				: result === 'too-many'
					? L('Te vaak geprobeerd. Wacht 15 minuten en probeer het opnieuw.', 'Too many attempts. Wait 15 minutes and try again.')
					: L('Geen verbinding. Controleer je internet en probeer het opnieuw.', 'No connection. Check your internet and try again.');
		busy = false;
	}
</script>

{#if !done}
<section class="card p-4 sm:p-6">
	<h2 class="text-lg font-bold">{self ? L('Beheer jij de groep?', 'Do you manage the group?') : L('Doe je zelf ook mee?', 'Do you take part too?')}</h2>
	<p class="mt-1 text-gray-600">
		{self
			? L('Log er met je tracker- of beheer-PIN bij in. Daarna staat alles in één menu.', 'Log in with your tracker or admin PIN as well. After that everything is in one menu.')
			: L('Log er met je eigen PIN bij in. Daarna staat alles in één menu. PIN onbekend? De tracker maakt bij Instellingen een nieuwe.', 'Log in with your own PIN as well. After that everything is in one menu. Don’t know it? The tracker makes a new one in Settings.')}
	</p>
	{#if open}
		<form onsubmit={add} class="mt-4">
			<label for="other-pin" class="block font-semibold mb-2">PIN</label>
			<div class="flex flex-wrap gap-2">
				<input id="other-pin" type="password" autocomplete="off" required bind:value={pin} aria-invalid={error ? true : undefined} aria-describedby={error ? 'other-pin-error' : undefined} class="field !w-44" />
				<button type="submit" disabled={busy || !pin.trim()} class="btn btn-solid">{busy ? L('Even kijken…', 'Checking…') : L('Inloggen', 'Log in')}</button>
				<button type="button" class="btn btn-quiet" onclick={() => { open = false; pin = ''; error = ''; }}>{L('Annuleren', 'Cancel')}</button>
			</div>
			{#if error}<p id="other-pin-error" role="alert" class="mt-2 text-danger-700 font-medium">{error}</p>{/if}
		</form>
	{:else}
		<button type="button" class="btn btn-quiet mt-3" onclick={() => (open = true)}>{L('Inloggen met een andere PIN', 'Log in with another PIN')}</button>
	{/if}
</section>
{/if}
