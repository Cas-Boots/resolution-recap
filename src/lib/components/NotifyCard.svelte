<script lang="ts">
	import { onMount } from 'svelte';
	import { disablePush, enablePush, pushState, refreshPush, type PushState } from '$lib/push';
	import { L } from '$lib/stores/locale.svelte';
	import Bell from '@lucide/svelte/icons/bell';

	/** `inviting`: only show up while there is something to switch on */
	let { inviting = false }: { inviting?: boolean } = $props();

	let status = $state<PushState | null>(null);
	let busy = $state(false);
	let error = $state('');

	onMount(async () => {
		status = await pushState().catch(() => 'unsupported' as const);
		if (status === 'on') void refreshPush().catch(() => {});
	});

	async function change(action: () => Promise<PushState>) {
		busy = true;
		error = '';
		try {
			status = await action();
		} catch {
			error = L('Dat is niet gelukt. Probeer het later opnieuw.', 'That didn’t work. Try again later.');
		}
		busy = false;
	}
</script>

{#if status === 'on' && !inviting}
	<p class="flex items-center gap-2 text-gray-700">
		<Bell size={18} aria-hidden="true" />
		<span class="flex-1">{L('Je krijgt een melding bij een nieuwe foto.', 'You get a notification for every new photo.')}</span>
		<button type="button" disabled={busy} onclick={() => change(async () => (await disablePush(), 'off'))} class="min-h-11 px-2 font-semibold underline underline-offset-4">{L('Uitzetten', 'Turn off')}</button>
	</p>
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
