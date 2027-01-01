<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { callApi } from '#lib/api.ts';
	import { login } from '#lib/login.ts';
	import { L } from '#lib/stores/locale.svelte.ts';

	let pin = $state('');
	let busy = $state(false);
	let error = $state('');

	const personId = $derived<number | null>(page.data.me?.personId ?? null);

	async function become(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		if (personId === null) {
			error = (await login(pin.trim())) ?? '';
			if (!error) await refreshAll();
			if (!error && personId === null) error = L('Dit is de reserve-PIN zelf. Vul je eigen PIN in.', 'This is the reserve PIN itself. Enter your own PIN.');
		}
		if (!error && personId !== null) {
			const { ok } = await callApi('people/manager', 'POST', { personId, isManager: true });
			if (ok) await refreshAll();
			else error = L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That failed. Check your internet and try again.');
		}
		pin = '';
		busy = false;
	}
</script>

<section class="card mb-6 p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Beheer met je eigen login', 'Manage with your own login')}</h2>
	<p class="mt-1 text-gray-700">
		{personId === null
			? L('Je gebruikt nu de reserve-PIN. Vul één keer je eigen PIN in, dan word jij beheerder en heb je deze niet meer nodig.', 'You are using the reserve PIN. Enter your own PIN once: then you become a manager and no longer need this one.')
			: L('Dit toestel gebruikt nog de reserve-PIN. Word zelf beheerder, dan heb je aan je eigen login genoeg.', 'This device still uses the reserve PIN. Become a manager yourself, then your own login is enough.')}
	</p>
	<form onsubmit={become} class="mt-3">
		{#if personId === null}<label for="own-pin" class="block text-sm font-medium">{L('Jouw eigen PIN', 'Your own PIN')}</label>{/if}
		<div class="mt-1 flex flex-wrap gap-2">
			{#if personId === null}
				<input id="own-pin" type="password" autocomplete="off" required bind:value={pin} aria-invalid={error ? true : undefined} aria-describedby={error ? 'own-pin-error' : undefined} class="field !w-44" />
			{/if}
			<button type="submit" disabled={busy} class="btn btn-solid">{busy ? L('Even kijken…', 'Checking…') : L('Maak mij beheerder', 'Make me a manager')}</button>
		</div>
		{#if error}<p id="own-pin-error" role="alert" class="mt-2 font-medium text-danger-700">{error}</p>{/if}
	</form>
	{#if personId === null}
		<p class="mt-3 text-sm text-gray-700">{L('Nog geen eigen PIN? Maak er een bij', 'No PIN of your own yet? Create one under')} <a href={resolve('admin/people')} class="font-semibold underline underline-offset-2">{L('Mensen', 'People')}</a>.</p>
	{/if}
</section>
