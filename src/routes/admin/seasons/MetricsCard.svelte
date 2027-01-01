<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { translateMetric } from '#lib/i18n.ts';
	import { metricEmoji, isSporting } from '#lib/metrics.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import type { PageData } from './$types';
	import GoalField from '#lib/components/GoalField.svelte';
	import { callApi } from '#lib/api.ts';

	let { data }: { data: PageData } = $props();

	type Metric = PageData['metrics'][number];

	// The app recognises these two by their English name
	const isBuiltIn = (metric: Metric) => ['sporting', 'cakes eaten'].includes(metric.name.toLowerCase());
	const label = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.name_nl);

	const metrics = $derived([...data.metrics].sort((a, b) => b.is_active - a.is_active || a.name.localeCompare(b.name)));
	const people = $derived(data.people.filter((p) => p.is_active));
	// Sporting goals have their place next to the people
	const goalMetrics = $derived(data.season ? metrics.filter((m) => m.is_active && !isSporting(m.name)) : []);

	let busy = $state(false);
	let error = $state('');
	let editing = $state<{ id: number; name: string; nameNl: string; emoji: string } | null>(null);
	let created = $state({ name: '', nameNl: '', emoji: '' });
	let adding = $state(false);

	const failed = () => L('Opslaan is niet gelukt. Bestaat deze naam al? Controleer anders je internet.', 'Saving failed. Does this name exist already? Otherwise check your internet.');

	async function add(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		const { ok } = await callApi('metrics', 'POST', {
			name: created.name.trim(),
			emoji: created.emoji.trim() || '📊',
			name_nl: created.nameNl.trim() || undefined
		});
		if (ok) {
			created = { name: '', nameNl: '', emoji: '' };
			adding = false;
			await refreshAll();
		} else error = failed();
		busy = false;
	}

	async function update(metric: Metric, change: { name?: string; nameNl?: string; emoji?: string; isActive?: boolean }) {
		busy = true;
		error = '';
		const { ok } = await callApi('metrics', 'PUT', {
			id: metric.id,
			name: (change.name ?? metric.name).trim() || metric.name,
			emoji: change.emoji?.trim() || metric.emoji,
			name_nl: (change.nameNl ?? metric.name_nl ?? '').trim() || undefined,
			isActive: change.isActive ?? !!metric.is_active
		});
		if (ok) {
			editing = null;
			await refreshAll();
		} else error = failed();
		busy = false;
	}

	function toggle(metric: Metric) {
		if (metric.is_active && !confirm(L(`"${label(metric)}" niet meer bijhouden? De logs blijven bewaard, maar staan nergens meer in de stand.`, `Stop tracking "${label(metric)}"? The entries are kept, but disappear from the stats.`))) return;
		void update(metric, { isActive: !metric.is_active });
	}
</script>

{#snippet fields(values: { name: string; nameNl: string; emoji: string }, fixedName: boolean)}
	<div class="grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-2">
		<label class="text-sm font-medium">
			Emoji
			<input bind:value={values.emoji} maxlength="12" class="field mt-1 text-center text-xl h-11" />
		</label>
		<label class="text-sm font-medium">
			{L('Naam', 'Dutch name')}
			<input bind:value={values.nameNl} maxlength="40" class="field mt-1" />
		</label>
		<label class="text-sm font-medium max-sm:col-span-2">
			{L('Engelse naam', 'English name')}
			<input bind:value={values.name} maxlength="40" required disabled={fixedName} class="field mt-1 disabled:opacity-60" />
		</label>
	</div>
	{#if fixedName}<p class="text-sm text-gray-600">{L('De Engelse naam ligt vast, want daaraan herkent de app dit onderdeel.', 'The English name is fixed, because the app recognises this item by it.')}</p>{/if}
{/snippet}

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Wat we bijhouden', 'What we track')}</h2>

	<ul class="mt-1 divide-y">
		{#each metrics as metric (metric.id)}
			<li class="py-3">
				{#if editing?.id === metric.id}
					<form class="space-y-3" onsubmit={(e) => { e.preventDefault(); if (editing) void update(metric, editing); }}>
						{@render fields(editing, isBuiltIn(metric))}
						<div class="flex flex-wrap gap-2">
							<button type="submit" disabled={busy} class="btn btn-solid">{L('Opslaan', 'Save')}</button>
							<button type="button" onclick={() => (editing = null)} class="btn btn-quiet">{L('Annuleren', 'Cancel')}</button>
							<button type="button" disabled={busy} onclick={() => toggle(metric)} class="btn {metric.is_active ? 'btn-danger' : 'btn-quiet'} sm:ml-auto">
								{metric.is_active ? L('Niet meer bijhouden', 'Stop tracking') : L('Weer bijhouden', 'Track again')}
							</button>
						</div>
					</form>
				{:else}
					<div class="flex items-center gap-3">
						<span class="text-2xl" aria-hidden="true">{metricEmoji(metric.name, metric.emoji)}</span>
						<div class="flex-1 min-w-0">
							<h3 class="font-bold truncate">{label(metric)}</h3>
							{#if !metric.is_active}<p class="text-sm text-gray-600">{L('Niet actief', 'Inactive')}</p>{/if}
						</div>
						<button
							type="button"
							onclick={() => (editing = { id: metric.id, name: metric.name, nameNl: metric.name_nl ?? '', emoji: metricEmoji(metric.name, metric.emoji) })}
							aria-label={L(`${label(metric)} bewerken`, `Edit ${label(metric)}`)}
							class="btn btn-quiet"
						>
							{L('Bewerken', 'Edit')}
						</button>
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	{#if adding}
		<form onsubmit={add} class="border-t pt-4 space-y-3">
			{@render fields(created, false)}
			<div class="flex gap-2">
				<button type="submit" disabled={busy || !created.name.trim()} class="btn btn-solid">{L('Toevoegen', 'Add')}</button>
				<button type="button" onclick={() => (adding = false)} class="btn btn-quiet">{L('Annuleren', 'Cancel')}</button>
			</div>
		</form>
	{:else}
		<button type="button" onclick={() => (adding = true)} class="btn btn-quiet">{L('Iets nieuws bijhouden', 'Track something new')}</button>
	{/if}
	{#if error}<p role="alert" class="mt-3 text-sm text-danger-600">{error}</p>{/if}

	{#each goalMetrics as metric (metric.id)}
		<details class="group mt-4 border-t pt-2">
			<summary class="min-h-11 flex items-center gap-2 font-semibold">
				<span aria-hidden="true">{metricEmoji(metric.name, metric.emoji)}</span>
				<span class="flex-1">{L(`Doelen ${data.season?.year}: ${label(metric).toLowerCase()}`, `Goals ${data.season?.year}: ${label(metric).toLowerCase()}`)}</span>
				<ChevronDown size={20} class="text-gray-500 group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ul class="divide-y">
				{#each people as person (person.id)}
					<li class="py-2 flex flex-wrap items-center gap-3">
						<span class="text-xl" aria-hidden="true">{person.emoji}</span>
						<span class="flex-1 min-w-0 truncate">{person.name}</span>
						<GoalField
							personId={person.id}
							personName={person.name}
							metricId={metric.id}
							metricLabel={label(metric)}
							target={data.goals.find((g) => g.person_id === person.id && g.metric_id === metric.id)?.target ?? null}
						/>
					</li>
				{/each}
			</ul>
		</details>
	{/each}
</section>
