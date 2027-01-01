<script lang="ts">
	import { onMount } from 'svelte';
	import { askInstall, install, watchInstall } from '#lib/install.svelte.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import EllipsisVertical from '@lucide/svelte/icons/ellipsis-vertical';
	import Share from '@lucide/svelte/icons/share';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import SquarePlus from '@lucide/svelte/icons/square-plus';

	let busy = $state(false);

	onMount(watchInstall);

	async function ask() {
		busy = true;
		await askInstall().catch(() => {});
		busy = false;
	}
</script>

{#snippet step(n: number, Icon: typeof Share | null, text: string, hint?: string)}
	<li class="flex items-center gap-3">
		<span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 font-bold text-brand-700">{#if Icon}<Icon size={22} aria-hidden="true" />{:else}{n}{/if}</span>
		<span class="leading-snug">{text}{#if hint}<span class="block text-sm text-gray-600">{hint}</span>{/if}</span>
	</li>
{/snippet}

{#if install.way === 'button'}
	<button type="button" disabled={busy} onclick={ask} class="btn btn-solid w-full"><Smartphone size={20} aria-hidden="true" />{L('Zet op beginscherm', 'Add to home screen')}</button>
{:else if install.way === 'iphone'}
	<ol class="space-y-2">
		{@render step(1, Share, L('Tik op Delen', 'Tap Share'), L('Niet te zien? Tik dan eerst op de drie puntjes.', 'Can’t see it? Tap the three dots first.'))}
		{@render step(2, SquarePlus, L('Kies ‘Zet op beginscherm’', 'Choose ‘Add to Home Screen’'), L('Die staat verder naar beneden in de lijst.', 'It is further down the list.'))}
		{@render step(3, null, L('Tik op ‘Voeg toe’ en open Recap vanaf je beginscherm', 'Tap ‘Add’ and open Recap from your home screen'), L('Vraagt Recap daar om je PIN? Dat is maar één keer.', 'Does Recap ask for your PIN there? That is only once.'))}
	</ol>
{:else if install.way === 'android'}
	<ol class="space-y-2">
		{@render step(1, EllipsisVertical, L('Open het menu van je browser', 'Open the menu of your browser'))}
		{@render step(2, SquarePlus, L('Kies ‘Toevoegen aan startscherm’ of ‘App installeren’', 'Choose ‘Add to home screen’ or ‘Install app’'))}
	</ol>
{:else if install.way === 'inApp'}
	<ol class="space-y-2">
		{@render step(1, Ellipsis, L('Open het menu van dit scherm', 'Open the menu of this screen'))}
		{@render step(2, null, L('Kies ‘Openen in browser’, dan kan het daar', 'Choose ‘Open in browser’, then you can do it there'))}
	</ol>
{/if}
