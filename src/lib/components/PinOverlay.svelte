<script lang="ts">
	import { base } from '$app/paths';
	import { L, toggleLocale, getT } from '$lib/stores/locale.svelte';
	import type { Role } from '$lib/seasonRules';
	import Tally from './Tally.svelte';

	interface Props {
		onSuccess: (role: Role) => void;
	}

	let { onSuccess }: Props = $props();

	const t = $derived(getT());
	let pin = $state('');
	let error = $state('');
	let loading = $state(false);
	let input: HTMLInputElement | undefined = $state();

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!pin.trim()) return;

		loading = true;
		error = '';

		try {
			const res = await fetch(`${base}/api/auth`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ pin: pin.trim() })
			});

			if (res.ok) {
				const data = await res.json();
				onSuccess(data.role);
				return;
			}
			error =
				res.status === 429
					? L('Te vaak geprobeerd. Wacht 15 minuten en probeer het opnieuw.', 'Too many attempts. Wait 15 minutes and try again.')
					: L('Deze PIN klopt niet. Kijk hem na en probeer het opnieuw.', 'This PIN is wrong. Check it and try again.');
			pin = '';
		} catch {
			error = L('Geen verbinding. Controleer je internet en probeer het opnieuw.', 'No connection. Check your internet and try again.');
		} finally {
			loading = false;
		}
		// The field was disabled while checking, so it lost focus
		requestAnimationFrame(() => input?.focus());
	}
</script>

<svelte:head><title>Recap</title></svelte:head>

<main class="min-h-dvh bg-field text-white flex flex-col justify-center px-6 py-10">
	<div class="w-full max-w-sm mx-auto">
		<Tally count={14} size={44} class="mb-6" />
		<h1 class="text-5xl font-extrabold leading-none">Recap</h1>
		<p class="mt-3 text-lg text-white/85">
			{L('Een jaar lang turven, op oudjaarsavond de uitslag.', 'A year of tallies, the results on New Year’s Eve.')}
		</p>

		<form onsubmit={handleSubmit} class="mt-8">
			<label for="pin" class="block font-semibold mb-2">{L('Jouw PIN', 'Your PIN')}</label>
			<input
				id="pin"
				bind:this={input}
				type="password"
				bind:value={pin}
				class="w-full h-14 px-4 text-2xl tracking-[0.3em] border-2 rounded-lg"
				disabled={loading}
				autocomplete="current-password"
				aria-invalid={!!error}
				aria-describedby={error ? 'pin-error' : undefined}
			/>
			{#if error}
				<p id="pin-error" role="alert" class="mt-2 rounded-lg bg-surface text-danger-700 px-3 py-2 font-medium">{error}</p>
			{/if}
			<button type="submit" disabled={loading || !pin.trim()} class="btn w-full h-14 mt-4 text-lg bg-gold text-gold-ink">
				{loading ? L('Even kijken…', 'Checking…') : L('Naar mijn stand', 'Open my tally')}
			</button>
		</form>

		<p class="mt-6 text-white/85">
			{L('Eerste keer hier, of je PIN kwijt? Vraag degene die Recap beheert om de uitnodigingslink of een nieuwe PIN.', 'First time here, or lost your PIN? Ask whoever runs Recap for the invite link or a new PIN.')}
		</p>

		<button type="button" onclick={toggleLocale} class="mt-6 min-h-11 underline underline-offset-4">{t.log.switchLanguage}</button>
	</div>
</main>
