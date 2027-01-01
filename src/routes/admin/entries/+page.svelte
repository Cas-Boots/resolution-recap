<script lang="ts">
	import { formatDay } from '$lib/dates';
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { tick } from 'svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tabs from '$lib/components/Tabs.svelte';
	import { translateMetric } from '$lib/i18n';
	import { metricEmoji, isSporting } from '$lib/metrics';
	import { canonicalSportTag, findSport, groupedSports, isListedSport, LEGACY_SPORT_DISPLAY, sportGroupNl } from '$lib/sports';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let { data }: { data: PageData } = $props();

	type Entry = PageData['entries'][number];
	type Tab = 'active' | 'deleted' | 'audit';

	const PAGE_SIZE = 50;
	const t = $derived(getT());

	let tab = $state<Tab>('active');
	let personFilter = $state(0);
	let metricFilter = $state(0);
	let limit = $state(PAGE_SIZE);
	let selected = $state<number[]>([]);
	let loading = $state(false);
	let error = $state('');
	let status = $state('');

	const tabs = $derived([
		{ id: 'active' as const, label: L(`Logs (${data.entries.length})`, `Entries (${data.entries.length})`) },
		{ id: 'deleted' as const, label: L(`Verwijderd (${data.deletedEntries.length})`, `Deleted (${data.deletedEntries.length})`) },
		{ id: 'audit' as const, label: L('Logboek', 'Change log') }
	]);

	const filtered = $derived(
		(tab === 'deleted' ? data.deletedEntries : data.entries).filter(
			(e) => (!personFilter || e.person_id === personFilter) && (!metricFilter || e.metric_id === metricFilter)
		)
	);
	const visible = $derived(filtered.slice(0, limit));
	const allSelected = $derived(visible.length > 0 && visible.every((e) => selected.includes(e.id)));

	function reset() {
		selected = [];
		limit = PAGE_SIZE;
		error = '';
		status = '';
	}

	const metricOf = (id: number) => data.metrics.find((m) => m.id === id);
	const isSportingId = (id: number) => isSporting(metricOf(id)?.name);
	function metricLabel(id: number): string {
		const metric = metricOf(id);
		return metric ? translateMetric(metric.name, getLocale(), metric.name_nl) : '';
	}

	function sportLabel(tag: string): string {
		const sport = findSport(tag);
		return sport ? (t.sports[sport.translationKey] ?? sport.englishLabel) : (LEGACY_SPORT_DISPLAY[tag]?.englishLabel ?? tag);
	}

	/** "🎾 Padel" for sport, "🍰 Taart gegeten" for the rest */
	function activity(entry: Entry): string {
		const tag = isSportingId(entry.metric_id) && entry.tags ? canonicalSportTag(entry.tags) : null;
		if (tag) return `${findSport(tag)?.emoji ?? LEGACY_SPORT_DISPLAY[tag]?.emoji ?? '🏅'} ${sportLabel(tag)}`;
		const metric = metricOf(entry.metric_id);
		return `${metric ? metricEmoji(metric.name, metric.emoji) : ''} ${metricLabel(entry.metric_id)}`;
	}

	const formatDate = (date: string) =>
		formatDay(new Date(`${date}T12:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
	// SQLite stores these in UTC
	const formatMoment = (moment: string) =>
		formatDay(new Date(`${moment.replace(' ', 'T')}Z`), getDateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	const countLabel = (count: number) => (count === 1 ? L('1 log', '1 entry') : L(`${count} logs`, `${count} entries`));

	async function send(method: 'PUT' | 'DELETE', payload: unknown, failed: string, done: string): Promise<boolean> {
		loading = true;
		error = '';
		status = '';
		const res = await fetch(`${base}/api/entries`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		}).catch(() => null);
		if (res?.ok) {
			selected = [];
			status = done;
			await invalidateAll();
		} else error = failed;
		loading = false;
		return !!res?.ok;
	}

	function remove(ids: number[]) {
		const label = countLabel(ids.length);
		if (!confirm(L(`${label} verwijderen? Je kunt dit terugdraaien bij Verwijderd.`, `Delete ${label}? You can undo this under Deleted.`))) return Promise.resolve(false);
		return send(
			'DELETE',
			{ ids },
			L('Verwijderen is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Deleting failed. Check your internet and try again.'),
			L(`${label} verwijderd.`, `${label} deleted.`)
		);
	}

	function restore(ids: number[]) {
		const label = countLabel(ids.length);
		return send(
			'DELETE',
			{ ids, action: 'undelete' },
			L('Terugzetten is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Restoring failed. Check your internet and try again.'),
			L(`${label} teruggezet.`, `${label} restored.`)
		);
	}

	let dialog: HTMLDialogElement | undefined = $state();
	let editing = $state<{ id: number; personId: number; metricId: number; entryDate: string; sport: string } | null>(null);

	async function edit(entry: Entry) {
		error = '';
		status = '';
		editing = {
			id: entry.id,
			personId: entry.person_id,
			metricId: entry.metric_id,
			entryDate: entry.entry_date,
			sport: isSportingId(entry.metric_id) && entry.tags ? canonicalSportTag(entry.tags) : ''
		};
		await tick();
		dialog?.showModal();
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!editing) return;
		const { sport, ...rest } = editing;
		const entry = data.entries.find((e) => e.id === rest.id);
		// The server needs the sport again, otherwise it refuses the change
		const tags = isSportingId(rest.metricId) ? sport : entry?.metric_id === rest.metricId ? (entry.tags ?? undefined) : undefined;
		const ok = await send(
			'PUT',
			{ ...rest, tags },
			L('Opslaan is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Saving failed. Check your internet and try again.'),
			L('De wijziging is opgeslagen.', 'The change has been saved.')
		);
		if (ok) dialog?.close();
	}

	async function removeEditing() {
		if (editing && (await remove([editing.id]))) dialog?.close();
	}

	function auditText(log: PageData['auditLogs'][number]): string {
		const metric = data.metrics.find((m) => m.name === log.metric_name);
		const what = `${log.person_name}, ${(metric ? metricLabel(metric.id) : log.metric_name).toLowerCase()}`;
		switch (log.action) {
			case 'create':
				return L(`Gelogd: ${what}`, `Logged: ${what}`);
			case 'update':
				return L(`Gewijzigd: ${what}`, `Changed: ${what}`);
			case 'delete':
				return L(`Verwijderd: ${what}`, `Deleted: ${what}`);
			default:
				return L(`Teruggezet: ${what}`, `Restored: ${what}`);
		}
	}

	function auditActor(log: PageData['auditLogs'][number]): string {
		const person = log.performed_by_person_id && data.people.find((p) => p.id === log.performed_by_person_id);
		if (person) return L(`door ${person.name}`, `by ${person.name}`);
		return log.performed_by === 'admin' ? L('door de beheerder', 'by the admin') : L('door de tracker', 'by the tracker');
	}
</script>

<PageHeader
	title={L('Logs', 'Entries')}
	subtitle={L('Logs verbeteren, verwijderen en terugzetten.', 'Correct, delete and restore entries.')}
/>

{#if !data.season}
	<p class="card p-5">{L('Er is nog geen seizoen. Maak er een aan bij Seizoenen.', 'There is no season yet. Create one under Seasons.')}</p>
{:else}
	<Tabs {tabs} active={tab} onselect={(id) => { tab = id; reset(); }} label={L('Soort logs', 'Kind of entries')} />

	<div class="mt-5 space-y-4">
		{#if error && !dialog?.open}<p role="alert" class="rounded-lg bg-danger-50 text-danger-800 px-4 py-3">{error}</p>{/if}
		<p role="status" class="text-sm text-brand-700 {status ? '' : 'sr-only'}">{status}</p>

		{#if tab === 'audit'}
			<section class="card p-4 sm:p-5">
				<h2 class="text-lg font-bold">{L('Laatste 50 wijzigingen', 'Last 50 changes')}</h2>
				{#if data.auditLogs.length === 0}
					<p class="mt-2 text-gray-600">{L('Er is nog niets gewijzigd.', 'Nothing has changed yet.')}</p>
				{:else}
					<ul class="mt-1 divide-y">
						{#each data.auditLogs as log (log.id)}
							<li class="py-2.5">
								<p>{auditText(log)}</p>
								<p class="text-sm text-gray-600">{formatMoment(log.performed_at)}, {auditActor(log)}</p>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else}
			<div class="grid grid-cols-2 gap-3">
				<label class="text-sm font-medium">
					{L('Wie', 'Who')}
					<select bind:value={personFilter} onchange={reset} class="field mt-1">
						<option value={0}>{L('Iedereen', 'Everyone')}</option>
						{#each data.people as person (person.id)}<option value={person.id}>{person.name}</option>{/each}
					</select>
				</label>
				<label class="text-sm font-medium">
					{L('Wat', 'What')}
					<select bind:value={metricFilter} onchange={reset} class="field mt-1">
						<option value={0}>{L('Alles', 'Everything')}</option>
						{#each data.metrics as metric (metric.id)}<option value={metric.id}>{metricLabel(metric.id)}</option>{/each}
					</select>
				</label>
			</div>

			{#if filtered.length === 0}
				<p class="card p-5 text-gray-700">
					{#if personFilter || metricFilter}{L('Geen logs met deze keuze. Kies iemand anders of Alles.', 'No entries for this choice. Pick someone else or Everything.')}
					{:else if tab === 'deleted'}{L('Er zijn geen verwijderde logs.', 'There are no deleted entries.')}
					{:else}{L(`In ${data.season.year} is nog niets gelogd.`, `Nothing has been logged in ${data.season.year} yet.`)}{/if}
				</p>
			{:else}
				<div class="card">
					<div class="flex items-center gap-2 px-3 min-h-14 border-b sticky top-0 lg:top-14 z-10 bg-surface rounded-t-xl">
						<label class="flex items-center gap-3 min-h-11 pl-1 flex-1 text-sm text-gray-700">
							<input type="checkbox" checked={allSelected} onchange={() => (selected = allSelected ? [] : visible.map((e) => e.id))} class="size-5 accent-solid" />
							{selected.length > 0 ? L(`${selected.length} gekozen`, `${selected.length} selected`) : countLabel(filtered.length)}
						</label>
						{#if selected.length > 0}
							{#if tab === 'deleted'}
								<button type="button" disabled={loading} onclick={() => restore(selected)} class="btn btn-solid">{L('Terugzetten', 'Restore')}</button>
							{:else}
								<button type="button" disabled={loading} onclick={() => remove(selected)} class="btn btn-danger">{L('Verwijderen', 'Delete')}</button>
							{/if}
						{/if}
					</div>
					<ul class="divide-y">
						{#each visible as entry (entry.id)}
							<li class="flex items-center {selected.includes(entry.id) ? 'bg-brand-50' : ''}">
								<label class="shrink-0 size-12 flex items-center justify-center">
									<input type="checkbox" value={entry.id} bind:group={selected} aria-label={L(`Kies ${entry.person_name}, ${formatDate(entry.entry_date)}`, `Select ${entry.person_name}, ${formatDate(entry.entry_date)}`)} class="size-5 accent-solid" />
								</label>
								{#if tab === 'active'}
									<button type="button" onclick={() => edit(entry)} aria-haspopup="dialog" class="flex-1 min-w-0 min-h-14 py-2 pr-3 flex items-center gap-2 text-left hover:bg-gray-50">
										{@render summary(entry)}
										<ChevronRight size={20} class="text-gray-500 shrink-0" aria-hidden="true" />
									</button>
								{:else}
									<div class="flex-1 min-w-0 min-h-14 py-2 pr-3 flex items-center gap-2">
										{@render summary(entry)}
										<button type="button" disabled={loading} onclick={() => restore([entry.id])} class="btn btn-quiet" aria-label={L(`Log van ${entry.person_name} terugzetten`, `Restore ${entry.person_name}'s entry`)}>{L('Terugzetten', 'Restore')}</button>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
				{#if filtered.length > limit}
					<button type="button" onclick={() => (limit += PAGE_SIZE)} class="btn btn-quiet w-full">
						{L(`Toon meer (nog ${filtered.length - limit})`, `Show more (${filtered.length - limit} left)`)}
					</button>
				{/if}
			{/if}
		{/if}
	</div>
{/if}

{#snippet summary(entry: Entry)}
	<span class="flex-1 min-w-0 sm:grid sm:grid-cols-[1fr_1.4fr_1fr] sm:items-center sm:gap-4">
		<span class="block truncate font-semibold">{entry.person_name}</span>
		<span class="block truncate">{activity(entry)}</span>
		<span class="block text-sm text-gray-600">
			{formatDate(entry.entry_date)}
			{#if entry.deleted_at}<span class="block">{L(`Verwijderd op ${formatMoment(entry.deleted_at)}`, `Deleted on ${formatMoment(entry.deleted_at)}`)}</span>{/if}
		</span>
	</span>
{/snippet}

<dialog bind:this={dialog} onclose={() => (editing = null)} aria-labelledby="edit-title" class="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface text-gray-800 p-5">
	{#if editing && data.season}
		<form onsubmit={save} class="space-y-4">
			<h2 id="edit-title" class="text-lg font-bold">{L('Log bewerken', 'Edit entry')}</h2>
			<label class="block text-sm font-medium">
				{L('Wie', 'Who')}
				<select bind:value={editing.personId} class="field mt-1">
					{#each data.people as person (person.id)}<option value={person.id}>{person.name}</option>{/each}
				</select>
			</label>
			<label class="block text-sm font-medium">
				{L('Wat', 'What')}
				<select bind:value={editing.metricId} class="field mt-1">
					{#each data.metrics as metric (metric.id)}<option value={metric.id}>{metricLabel(metric.id)}</option>{/each}
				</select>
			</label>
			{#if isSportingId(editing.metricId)}
				<label class="block text-sm font-medium">
					{L('Welke sport', 'Which sport')}
					<select bind:value={editing.sport} required class="field mt-1">
						<option value="" disabled>{L('Kies een sport', 'Choose a sport')}</option>
						{#if editing.sport && !isListedSport(editing.sport)}<option value={editing.sport}>{sportLabel(editing.sport)}</option>{/if}
						{#each groupedSports() as group (group.label)}
							<optgroup label={L(sportGroupNl(group.label), group.label)}>
								{#each group.sports as sport (sport.value)}<option value={sport.value}>{t.sports[sport.translationKey] ?? sport.englishLabel}</option>{/each}
							</optgroup>
						{/each}
					</select>
				</label>
			{/if}
			<label class="block text-sm font-medium">
				{L('Datum', 'Date')}
				<input type="date" bind:value={editing.entryDate} required min="{data.season.year}-01-01" max="{data.season.year}-12-31" class="field mt-1" />
			</label>
			{#if error}<p role="alert" class="text-sm text-danger-600">{error}</p>{/if}
			<div class="grid grid-cols-2 gap-2">
				<button type="submit" disabled={loading} class="btn btn-solid">{L('Opslaan', 'Save')}</button>
				<button type="button" onclick={() => dialog?.close()} class="btn btn-quiet">{L('Annuleren', 'Cancel')}</button>
				<button type="button" onclick={removeEditing} disabled={loading} class="btn btn-danger col-span-2">{L('Log verwijderen', 'Delete entry')}</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	dialog::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
</style>
