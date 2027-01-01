<script lang="ts">
	import { base } from '$app/paths';
	import { disablePush } from '$lib/push';
	import { version } from '$app/environment';
	import { loadLatest } from '$lib/update';
	import { getDateLocale, getT, L, toggleLocale } from '$lib/stores/locale.svelte';

	const t = $derived(getT());
	let failed = $state(false);
	let loading = $state(false);
	// The version is the moment it was built
	const built = $derived(new Date(Number(version)).toLocaleString(getDateLocale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }));

	async function logout() {
		await disablePush().catch(() => {});
		const res = await fetch(`${base}/api/auth`, { method: 'DELETE' }).catch(() => null);
		if (res?.ok) location.href = `${base}/`;
		else failed = true;
	}
</script>

<div class="flex gap-2">
	<button type="button" onclick={toggleLocale} class="chip justify-center flex-1">{t.log.switchLanguage}</button>
	<button type="button" onclick={logout} class="chip justify-center flex-1">{t.log.logout}</button>
</div>
<div class="text-center">
	<button type="button" disabled={loading} onclick={() => ((loading = true), loadLatest())} class="chip justify-center w-full">{loading ? L('Even wachten…', 'One moment…') : L('Nieuwste versie laden', 'Load the newest version')}</button>
	<p class="mt-1 text-sm text-gray-600">{L(`Je hebt de versie van ${built}`, `You have the version of ${built}`)}</p>
</div>
{#if failed}<p role="alert" class="text-danger-700 font-medium">{L('Uitloggen is niet gelukt. Controleer je internet.', 'Logging out failed. Check your internet.')}</p>{/if}
