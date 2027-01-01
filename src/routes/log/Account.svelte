<script lang="ts">
	import { base } from '$app/paths';
	import { disablePush } from '$lib/push';
	import { getT, L, toggleLocale } from '$lib/stores/locale.svelte';

	const t = $derived(getT());
	let failed = $state(false);

	async function logout() {
		await disablePush().catch(() => {});
		const res = await fetch(`${base}/api/auth`, { method: 'DELETE' }).catch(() => null);
		if (res?.ok) location.href = `${base}/`;
		else failed = true;
	}
</script>

<div class="flex gap-2">
	<button type="button" onclick={toggleLocale} class="btn btn-quiet flex-1">{t.log.switchLanguage}</button>
	<button type="button" onclick={logout} class="btn btn-quiet flex-1">{t.log.logout}</button>
</div>
{#if failed}<p role="alert" class="text-danger-700 font-medium">{L('Uitloggen is niet gelukt. Controleer je internet.', 'Logging out failed. Check your internet.')}</p>{/if}
