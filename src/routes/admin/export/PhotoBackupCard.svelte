<script lang="ts">
	import type { PhotoBackupStatus } from '#lib/server/photoBackup.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';

	let { status }: { status: PhotoBackupStatus } = $props();

	const checked = $derived(
		status.checkedAt && new Date(status.checkedAt).toLocaleString(getDateLocale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })
	);
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Back-up van de foto’s', 'Backup of the photos')}</h2>
	{#if !status.configured}
		<p class="mt-2 text-gray-700">{L('Staat nog uit: de foto’s staan alleen op de server. In de README staat hoe je dit aanzet.', 'Still off: the photos are only on the server. The README explains how to turn this on.')}</p>
	{:else}
		<p class="mt-2 font-semibold">{L(`${status.safe} van de ${status.total} foto’s zijn veilig`, `${status.safe} of ${status.total} photos are safe`)}</p>
		<p class="mt-1 text-sm text-gray-700">{checked ? L(`Laatst bijgewerkt op ${checked}.`, `Last updated on ${checked}.`) : L('De eerste keer begint vanzelf, een halve minuut na het opstarten.', 'The first time starts by itself, half a minute after starting up.')}</p>
		{#if status.failed}<p role="alert" class="mt-2 font-medium text-danger-700">{L('De laatste keer ging het mis. We proberen het elk uur opnieuw. Blijft dit staan? Controleer dan de sleutel en het adres van de opslag.', 'The last time failed. We try again every hour. Does this stay? Then check the key and address of the storage.')}</p>{/if}
	{/if}
</section>
