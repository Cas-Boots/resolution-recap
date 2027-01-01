<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import ShareButton from '$lib/components/ShareButton.svelte';
	import Tally from '$lib/components/Tally.svelte';
	import { getT, L, toggleLocale } from '$lib/stores/locale.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	type Person = PageData['people'][number];
	const t = $derived(getT());
	let chosen = $state<Person | null>(null);
	let pin = $state<string | null>(null);
	let busy = $state(false);
	let error = $state('');

	async function claim(person: Person) {
		busy = true;
		error = '';
		try {
			const res = await fetch(`${base}/api/join`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ token: page.params.token, personId: person.id })
			});
			if (res.ok) {
				pin = (await res.json()).pin;
			} else {
				chosen = null;
				error =
					res.status === 409
						? L(`${person.name} heeft al een account. Was jij dat niet? Vraag dan om een nieuwe PIN.`, `${person.name} already has an account. Wasn’t that you? Then ask for a new PIN.`)
						: L('Dat is niet gelukt. Probeer het opnieuw.', 'That didn’t work. Try again.');
				await invalidateAll();
			}
		} catch {
			error = L('Geen verbinding. Controleer je internet en probeer het opnieuw.', 'No connection. Check your internet and try again.');
		}
		busy = false;
	}
</script>

<svelte:head>
	<title>Recap</title>
</svelte:head>

<main class="min-h-dvh bg-field text-white flex flex-col justify-center px-6 py-10">
	<div class="w-full max-w-sm mx-auto">
		<Tally count={14} size={44} class="mb-6" />

		{#if pin && chosen}
			<h1 class="text-4xl font-extrabold leading-tight">{L(`Je bent binnen, ${chosen.name}`, `You’re in, ${chosen.name}`)}</h1>
			<p class="mt-3 text-lg text-white/85">
				{L('Op deze telefoon blijf je ingelogd. Bewaar je PIN voor als je ergens anders wilt inloggen. Je kunt hem later zelf wijzigen.', 'You stay logged in on this phone. Keep your PIN for logging in somewhere else. You can change it later.')}
			</p>
			<div class="mt-6 rounded-lg bg-surface text-gray-900 p-4" role="status">
				<p class="text-sm">{L('Jouw PIN', 'Your PIN')}</p>
				<p class="score text-5xl mt-1 mb-3 select-all" style="letter-spacing: 0.08em">{pin}</p>
				<ShareButton text={pin} variant="copy" />
			</div>
			<a href="{base}/log" data-sveltekit-reload class="btn w-full h-14 mt-4 text-lg bg-gold text-gold-ink">{L('Ga verder', 'Continue')}</a>
		{:else if !data.valid}
			<h1 class="text-4xl font-extrabold leading-tight">{L('Deze link werkt niet meer', 'This link no longer works')}</h1>
			<p class="mt-3 text-lg text-white/85">{L('Vraag om een nieuwe uitnodigingslink, of log in met je PIN.', 'Ask for a new invite link, or log in with your PIN.')}</p>
			<a href="{base}/" class="btn w-full h-14 mt-6 text-lg bg-gold text-gold-ink">{L('Inloggen met PIN', 'Log in with PIN')}</a>
		{:else if chosen}
			{@const person = chosen}
			<p class="text-6xl" aria-hidden="true">{person.emoji}</p>
			<h1 class="mt-3 text-4xl font-extrabold leading-tight">{L(`Ben jij ${person.name}?`, `Are you ${person.name}?`)}</h1>
			<p class="mt-3 text-lg text-white/85">{L('Hierna kan niemand anders deze naam nog kiezen.', 'After this nobody else can choose this name.')}</p>
			{#if data.role}
				<p class="mt-3 rounded-lg bg-surface text-gray-900 px-3 py-2">
					{data.role === 'admin'
						? L('Je bent nu ingelogd als beheerder. Op dit toestel word je daarmee deelnemer. Terug kan door uit te loggen en je beheer-PIN in te vullen.', 'You are logged in as admin. This makes you a participant on this device. To go back, log out and enter your admin PIN.')
						: L('Je bent nu ingelogd als tracker. Op dit toestel word je daarmee deelnemer. Terug kan door uit te loggen en je tracker-PIN in te vullen.', 'You are logged in as tracker. This makes you a participant on this device. To go back, log out and enter your tracker PIN.')}
				</p>
			{/if}
			<button type="button" disabled={busy} onclick={() => claim(person)} class="btn w-full h-14 mt-6 text-lg bg-gold text-gold-ink">
				{busy ? L('Even geduld…', 'One moment…') : L('Ja, dat ben ik', 'Yes, that’s me')}
			</button>
			<button type="button" disabled={busy} onclick={() => (chosen = null)} class="mt-3 w-full min-h-11 font-semibold underline underline-offset-4">{L('Nee, terug', 'No, go back')}</button>
		{:else}
			<h1 class="text-5xl font-extrabold leading-none">Recap</h1>
			{#if data.people.length > 0}
				<p class="mt-3 text-lg text-white/85">{L('Sporten, turven en elkaar aanmoedigen, een jaar lang. Wie ben jij?', 'A year of workouts, tallies and cheering each other on. Who are you?')}</p>
				<ul class="mt-6 grid grid-cols-2 gap-3">
					{#each data.people as person (person.id)}
						<li>
							<button
								type="button"
								onclick={() => {
									error = '';
									chosen = person;
								}}
								class="w-full min-h-24 rounded-lg bg-surface text-gray-900 p-3 flex flex-col items-center justify-center gap-1 font-bold text-lg"
							>
								<span class="text-3xl" aria-hidden="true">{person.emoji}</span>
								<span class="max-w-full truncate">{person.name}</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 text-lg text-white/85">{L('Iedereen heeft al een account.', 'Everyone already has an account.')}</p>
			{/if}
			<p class="mt-6 text-white/85">{L('Staat je naam er niet bij? Dan heb je al een PIN.', 'Is your name not here? Then you already have a PIN.')}</p>
			<a href="{base}/" class="inline-flex items-center min-h-11 font-semibold underline underline-offset-4">{L('Inloggen met PIN', 'Log in with PIN')}</a>
		{/if}

		{#if error}
			<p role="alert" class="mt-4 rounded-lg bg-surface text-danger-700 px-3 py-2 font-medium">{error}</p>
		{/if}
		{#if !pin}
			<button type="button" onclick={toggleLocale} class="mt-4 block min-h-11 underline underline-offset-4">{t.log.switchLanguage}</button>
		{/if}
	</div>
</main>
