<script lang="ts">
	import { onMount } from 'svelte';
	import { isOpenAsApp } from '#lib/install.svelte.ts';
	import { login } from '#lib/login.ts';
	import { L, toggleLocale, getT } from '#lib/stores/locale.svelte.ts';
	import Tally from './Tally.svelte';

	const t = $derived(getT());
	let pin = $state('');
	let error = $state('');
	let loading = $state(false);
	let inApp = $state(false);
	let input: HTMLInputElement | undefined = $state();

	onMount(() => {
		inApp = isOpenAsApp();
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!pin.trim()) return;

		loading = true;
		error = (await login(pin.trim())) ?? '';
		// The same address again, now with its contents
		if (!error) return location.reload();
		pin = '';
		loading = false;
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

		{#if inApp}
			<!-- An iPhone keeps the login of the app apart from that of the browser -->
			<p class="mt-6 font-semibold">
				{L('Net op je beginscherm gezet? Log dan hier één keer in. PIN kwijt? In je browser kies je onderaan Loggen een nieuwe.', 'Just added it to your home screen? Then log in here once. Lost your PIN? In your browser you can choose a new one at the bottom of Log.')}
			</p>
		{/if}
		<p class="mt-6 text-white/85">
			{L('Eerste keer hier, of je PIN kwijt? Vraag degene die Recap beheert om de uitnodigingslink of een nieuwe PIN.', 'First time here, or lost your PIN? Ask whoever runs Recap for the invite link or a new PIN.')}
		</p>

		<button type="button" onclick={toggleLocale} class="mt-6 min-h-11 underline underline-offset-4">{t.log.switchLanguage}</button>
	</div>
</main>
