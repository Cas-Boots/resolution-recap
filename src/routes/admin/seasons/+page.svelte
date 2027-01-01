<script lang="ts">
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { callApi } from '$lib/api';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { L } from '$lib/stores/locale.svelte';
	import MetricsCard from './MetricsCard.svelte';

	let { data }: { data: PageData } = $props();

	const active = $derived(data.seasons.find((s) => s.is_active));
	// svelte-ignore state_referenced_locally
	let newYear = $state((data.seasons[0]?.year ?? new Date().getFullYear() - 1) + 1);
	let loading = $state(false);
	let error = $state('');

	/** Seasons get the name "Season 2027"; show that in the chosen language */
	const seasonName = (season: { name: string; year: number }) =>
		season.name === `Season ${season.year}` ? L(`Seizoen ${season.year}`, season.name) : season.name;

	const noConnection = () => L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That failed. Check your internet and try again.');

	async function createSeason(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		if (!Number.isInteger(newYear) || newYear < 2020 || newYear > 2100) {
			error = L('Vul een jaar in tussen 2020 en 2100.', 'Enter a year between 2020 and 2100.');
			return;
		}
		if (data.seasons.some((s) => s.year === newYear)) {
			error = L(`Seizoen ${newYear} bestaat al.`, `Season ${newYear} already exists.`);
			return;
		}
		loading = true;
		const { ok } = await callApi('seasons', 'POST', { year: newYear, name: `Season ${newYear}` });
		if (ok) {
			await invalidateAll();
			newYear = data.seasons[0].year + 1;
		} else error = noConnection();
		loading = false;
	}

	async function activate(season: { id: number; year: number }) {
		if (!confirm(L(`Seizoen ${season.year} starten? Iedereen logt vanaf nu in ${season.year}. Het vorige seizoen blijft te bekijken.`, `Start season ${season.year}? From now on everyone logs in ${season.year}. The previous season can still be viewed.`))) return;
		loading = true;
		error = '';
		const { ok } = await callApi('seasons', 'PUT', { id: season.id });
		if (ok) await invalidateAll();
		else error = noConnection();
		loading = false;
	}
</script>

<PageHeader
	title={L('Seizoenen', 'Seasons')}
	subtitle={L('Elk jaar een nieuw seizoen. Nieuwe logs gaan naar het actieve seizoen.', 'A new season every year. New entries go to the active season.')}
/>

<div class="space-y-6">
	<section class="card p-4 sm:p-5">
		<h2 class="text-lg font-bold">{L('Alle seizoenen', 'All seasons')}</h2>
		{#if !active}
			<p class="mt-2 rounded-lg bg-danger-50 text-danger-800 px-3 py-2.5 text-sm">
				{data.seasons.length > 0
					? L('Er is geen actief seizoen, dus niemand kan loggen. Start er hieronder een.', 'There is no active season, so nobody can log. Start one below.')
					: L('Er is nog geen seizoen. Maak hieronder het eerste aan.', 'There is no season yet. Create the first one below.')}
			</p>
		{/if}
		<ul class="divide-y">
			{#each data.seasons as season (season.id)}
				<li class="py-3 flex items-center gap-3 min-h-16">
					<div class="flex-1 min-w-0">
						<h3 class="score text-xl">{season.year}</h3>
						{#if seasonName(season) !== L(`Seizoen ${season.year}`, `Season ${season.year}`)}<p class="text-sm text-gray-600">{season.name}</p>{/if}
					</div>
					{#if season.is_active}
						<span class="rounded-lg bg-brand-50 text-brand-700 font-semibold px-3 py-1.5">{L('Actief', 'Active')}</span>
					{:else}
						<button type="button" onclick={() => activate(season)} disabled={loading} class="btn btn-quiet" aria-label={L(`Seizoen ${season.year} actief maken`, `Make season ${season.year} active`)}>
							{L('Maak actief', 'Make active')}
						</button>
					{/if}
				</li>
			{/each}
		</ul>

		<form onsubmit={createSeason} novalidate class="border-t pt-4">
			<div class="flex items-end gap-2">
				<label class="text-sm font-medium">
					{L('Nieuw seizoen', 'New season')}
					<input type="number" inputmode="numeric" bind:value={newYear} min="2020" max="2100" class="field mt-1 !w-28" />
				</label>
				<button type="submit" disabled={loading} class="btn btn-solid">{L('Aanmaken', 'Create')}</button>
			</div>
			<p class="mt-2 text-sm text-gray-600">{L('Een nieuw seizoen begint pas als je het actief maakt.', 'A new season only starts once you make it active.')}</p>
			{#if error}<p role="alert" class="mt-2 text-sm text-danger-600">{error}</p>{/if}
		</form>
	</section>

	<MetricsCard {data} />
</div>
