<script lang="ts">
	import { onMount } from 'svelte';
	import { install, installLater, watchInstall } from '#lib/install.svelte.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import InstallSteps from './InstallSteps.svelte';
	import Smartphone from '@lucide/svelte/icons/smartphone';

	/** `inviting`: until somebody puts it away. Without it: only after that, folded up, to find it again */
	let { inviting = false }: { inviting?: boolean } = $props();

	onMount(watchInstall);
</script>

{#if install.way !== null && install.way !== 'none' && install.later !== inviting}
	{#if inviting}
		<section class="card p-4 text-gray-900">
			<h2 class="flex items-center gap-2 text-lg font-bold"><Smartphone size={20} aria-hidden="true" />{L('Zet Recap op je beginscherm', 'Put Recap on your home screen')}</h2>
			<p class="mt-1 mb-3 text-gray-700">{L('Dan open je het als een app: met één tik, op het hele scherm en met meldingen.', 'Then it opens like an app: with one tap, full screen and with notifications.')}</p>
			<InstallSteps />
			<button type="button" onclick={installLater} class="mt-2 min-h-11 w-full font-semibold underline underline-offset-4">{L('Niet nu', 'Not now')}</button>
		</section>
	{:else}
		<details class="card px-4 py-1">
			<summary class="min-h-11 py-2.5 font-semibold"><Smartphone size={18} aria-hidden="true" class="-mt-0.5 inline" /> {L('Zet Recap op je beginscherm', 'Put Recap on your home screen')}</summary>
			<div class="pt-1 pb-3"><InstallSteps /></div>
		</details>
	{/if}
{/if}
