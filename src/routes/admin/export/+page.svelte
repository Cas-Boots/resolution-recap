<script lang="ts">
	import type { PageData } from './$types';
	import { resolve } from '$app/paths';
	import PhotoBackupCard from './PhotoBackupCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { localDateString } from '#lib/seasonRules.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import Download from '@lucide/svelte/icons/download';

	let { data }: { data: PageData } = $props();

	let loading = $state(false);
	let result = $state<'done' | 'failed' | null>(null);

	async function download() {
		loading = true;
		result = null;
		try {
			const res = await fetch(resolve('api/export'));
			if (!res.ok) throw new Error(String(res.status));
			const url = URL.createObjectURL(await res.blob());
			const a = document.createElement('a');
			a.href = url;
			a.download = `resolution-recap-backup-${localDateString()}.json`;
			a.click();
			URL.revokeObjectURL(url);
			result = 'done';
		} catch {
			result = 'failed';
		} finally {
			loading = false;
		}
	}
</script>

<PageHeader
	title={L('Back-up', 'Backup')}
	subtitle={L('Een kopie van alle gegevens, van alle jaren.', 'A copy of all data, from every year.')}
	seasonMenu={false}
/>

<div class="space-y-6">
	<section class="card p-4 sm:p-5 space-y-4">
		<h2 class="text-lg font-bold">{L('Nu downloaden', 'Download now')}</h2>
		<dl class="space-y-3">
			<div>
				<dt class="font-semibold">{L('Zit erin', 'Included')}</dt>
				<dd class="text-gray-700">{L('Seizoenen, mensen, logs (ook verwijderde), doelen, prestaties, landen en het logboek.', 'Seasons, people, entries (deleted ones too), goals, achievements, countries and the change log.')}</dd>
			</div>
			<div class="rounded-lg bg-danger-50 text-danger-800 px-3 py-2.5">
				<dt class="font-semibold">{L('Zit er niet in: foto’s', 'Not included: photos')}</dt>
				<dd class="text-sm mt-0.5">{L('De foto’s staan alleen op de server, in de map photos naast de database. Gaat de server verloren, dan zijn ze weg. Iedereen kan ze downloaden bij Album. Doe dat af en toe.', 'Photos only exist on the server, in the photos folder next to the database. If the server is lost, so are they. Everybody can download them under Album. Do that now and then.')}</dd>
			</div>
			<div>
				<dt class="font-semibold">{L('Zit er niet in: PIN’s', 'Not included: PINs')}</dt>
				<dd class="text-gray-700">{L('Na het terugzetten geef je iedereen een nieuwe PIN.', 'After restoring you give everyone a new PIN.')}</dd>
			</div>
		</dl>
		<button type="button" onclick={download} disabled={loading} class="btn btn-solid max-sm:w-full">
			<Download size={20} aria-hidden="true" />
			{loading ? L('Bezig…', 'Working…') : L('Back-up downloaden', 'Download backup')}
		</button>
		{#if result === 'done'}
			<p role="status" class="text-sm text-brand-700">{L('De back-up is gedownload. Bewaar het bestand niet openbaar, er staan namen en notities in.', 'The backup has been downloaded. Do not store it publicly, it holds names and notes.')}</p>
		{:else if result === 'failed'}
			<p role="alert" class="text-sm text-danger-600">{L('Downloaden is niet gelukt. Controleer je internet en probeer het opnieuw.', 'The download failed. Check your internet and try again.')}</p>
		{/if}
	</section>

	<section class="card p-4 sm:p-5">
		<h2 class="text-lg font-bold">{L('Elke nacht automatisch', 'Automatically every night')}</h2>
		<p class="mt-1 text-gray-700">{L('Elke nacht komt er ook een back-up in de map backups op GitHub, zonder foto’s. Krijg je van GitHub een mail dat de back-up is mislukt, download er dan hier zelf een.', 'Every night a backup is also saved in the backups folder on GitHub, without photos. If GitHub emails you that the backup failed, download one here yourself.')}</p>
	</section>

	<PhotoBackupCard status={data.photoBackup} />

	<p class="text-sm text-gray-600">
		<a href={resolve('admin/telemetry')} class="underline underline-offset-2 inline-flex items-center min-h-11">{L('Technische metingen van het overzicht', 'Technical measurements of the overview')}</a>
	</p>
</div>
