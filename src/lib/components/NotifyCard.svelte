<script lang="ts">
	import { onMount } from 'svelte';
	import { choosePush, disablePush, enablePush, pushState, refreshPush, type PushChoices, type PushState } from '#lib/push.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import Bell from '@lucide/svelte/icons/bell';

	/** `inviting`: only show up while there is something to switch on */
	let { inviting = false }: { inviting?: boolean } = $props();

	let status = $state<PushState | null>(null);
	let choices = $state<PushChoices | null>(null);
	let busy = $state(false);
	let error = $state('');

	onMount(async () => {
		status = await pushState().catch(() => 'unsupported' as const);
		if (status === 'on') await loadChoices();
	});

	async function loadChoices() {
		choices = await refreshPush().catch(() => null);
	}

	async function choose(kind: keyof PushChoices) {
		if (!choices) return;
		const before = choices;
		choices = { ...choices, [kind]: !choices[kind] };
		error = '';
		await choosePush(choices).catch(() => {
			choices = before;
			error = L('Dat is niet opgeslagen. Controleer je internet.', 'That was not saved. Check your internet.');
		});
	}

	async function change(action: () => Promise<PushState>) {
		busy = true;
		error = '';
		try {
			status = await action();
			if (status === 'on') await loadChoices();
		} catch {
			error = L('Dat is niet gelukt. Probeer het later opnieuw.', 'That didn’t work. Try again later.');
		}
		busy = false;
	}
</script>

{#if status === 'on' && !inviting}
	<details class="card px-4 py-1">
		<summary class="min-h-11 py-2.5 font-semibold"><Bell size={18} aria-hidden="true" class="-mt-0.5 inline" /> {L('Meldingen staan aan', 'Notifications are on')}</summary>
		{#if choices}
			<label class="flex min-h-11 items-center gap-3"><input type="checkbox" checked={choices.photos} onchange={() => choose('photos')} class="h-5 w-5" /> {L('Nieuwe foto’s van anderen', 'New photos by others')}</label>
			<label class="flex min-h-11 items-center gap-3"><input type="checkbox" checked={choices.reminders} onchange={() => choose('reminders')} class="h-5 w-5" /> {L('Weekstand en herinneringen', 'Weekly standings and reminders')}</label>
		{/if}
		<p class="text-sm text-gray-600">{L('Reacties op jouw foto’s krijg je altijd. Tussen 22:00 en 8:00 is alles stil.', 'You always get reactions to your own photos. Between 22:00 and 8:00 everything is silent.')}</p>
		{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}
		<button type="button" disabled={busy} onclick={() => change(async () => (await disablePush(), 'off'))} class="min-h-11 font-semibold underline underline-offset-4">{L('Alles uitzetten', 'Turn everything off')}</button>
	</details>
{:else if status === 'off' || status === 'install' || (status === 'blocked' && !inviting)}
	<section class="card p-4">
		<h2 class="flex items-center gap-2 text-lg font-bold"><Bell size={20} aria-hidden="true" />{L('Weet het als iemand sport', 'Know when someone works out')}</h2>
		{#if status === 'off'}
			<p class="mt-1 text-gray-700">{L('Krijg een melding zodra iemand een foto plaatst.', 'Get a notification when someone posts a photo.')}</p>
			<button type="button" disabled={busy} onclick={() => change(enablePush)} class="btn btn-solid mt-3 w-full">{busy ? L('Even wachten…', 'One moment…') : L('Meldingen aanzetten', 'Turn on notifications')}</button>
		{:else if status === 'install'}
			<p class="mt-1 text-gray-700">{L('Op een iPhone werkt dat alleen vanaf je beginscherm. Tik in Safari op Delen en dan op ‘Zet op beginscherm’. Open Recap daarna vanaf daar.', 'On an iPhone this only works from your home screen. In Safari tap Share, then ‘Add to Home Screen’. Then open Recap from there.')}</p>
		{:else}
			<p class="mt-1 text-gray-700">{L('Meldingen zijn geblokkeerd. Sta ze voor deze site toe in de instellingen van je telefoon of browser.', 'Notifications are blocked. Allow them for this site in the settings of your phone or browser.')}</p>
		{/if}
		{#if error}<p role="alert" class="mt-2 font-medium text-danger-700">{error}</p>{/if}
	</section>
{/if}
