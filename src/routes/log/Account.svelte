<script lang="ts">
	import { logout } from '#lib/login.ts';
	import { version } from '$app/env';
	import { loadLatest } from '#lib/update.ts';
	import { getDateLocale, getT, L, toggleLocale } from '#lib/stores/locale.svelte.ts';

	const t = $derived(getT());
	let failed = $state(false);
	let loading = $state(false);
	// The version is the moment it was built
	const built = $derived(new Date(Number(version)).toLocaleString(getDateLocale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }));

	async function leave() {
		failed = !(await logout());
	}
</script>

<div class="flex gap-2">
	<button type="button" onclick={toggleLocale} class="chip justify-center flex-1">{t.log.switchLanguage}</button>
	<button type="button" onclick={leave} class="chip justify-center flex-1">{t.log.logout}</button>
</div>
<div class="text-center">
	<button type="button" disabled={loading} onclick={() => ((loading = true), loadLatest())} class="chip justify-center w-full">{loading ? L('Even wachten…', 'One moment…') : L('Nieuwste versie laden', 'Load the newest version')}</button>
	<p class="mt-1 text-sm text-gray-600">{L(`Je hebt de versie van ${built}`, `You have the version of ${built}`)}</p>
</div>
{#if failed}<p role="alert" class="text-danger-700 font-medium">{L('Uitloggen is niet gelukt. Controleer je internet.', 'Logging out failed. Check your internet.')}</p>{/if}
