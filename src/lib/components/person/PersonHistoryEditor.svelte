<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import type { EntryWithNames, Metric, Person } from '#lib/server/db/index.ts';
	import { resolve } from '$app/paths';
	import { refreshAll } from '$app/navigation';
	import { getLocale, getT, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { isSporting } from '#lib/metrics.ts';
	import { groupedSports, isListedSport, sportGroupNl } from '#lib/sports.ts';
	import { day, firstTag, num, sport } from './text';

	interface Props {
		entries: EntryWithNames[];
		metrics: Metric[];
		person: Person;
		year: number;
	}

	let { entries, metrics, person, year }: Props = $props();

	const PAGE = 10;
	const t = $derived(getT());

	let onDate = $state('');
	let shown = $state(PAGE);

	const sorted = $derived([...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.id - a.id));
	const matching = $derived(onDate ? sorted.filter((e) => e.entry_date === onDate) : sorted);

	function metricOf(entry: EntryWithNames) {
		const metric = metrics.find((m) => m.id === entry.metric_id);
		return {
			icon: { metric: { name: entry.metric_name, emoji: metric?.emoji } },
			name: translateMetric(entry.metric_name, getLocale(), metric?.name_nl)
		};
	}

	/** The sport if there is one, otherwise what was logged */
	function label(entry: EntryWithNames) {
		const tag = firstTag(entry.tags);
		return tag ? { icon: { sport: tag }, name: sport(tag).name } : metricOf(entry);
	}

	let dialog: HTMLDialogElement | undefined = $state();
	let editing = $state<EntryWithNames | null>(null);
	let editDate = $state('');
	let editSport = $state('');
	let busy = $state<'save' | 'delete' | null>(null);
	let error = $state('');
	const isSport = $derived(isSporting(editing?.metric_name));

	function edit(entry: EntryWithNames) {
		editing = entry;
		editDate = entry.entry_date;
		editSport = firstTag(entry.tags) ?? '';
		error = '';
		dialog?.showModal();
	}

	async function send(action: 'save' | 'delete', method: 'PUT' | 'DELETE', body: object, failure: string) {
		busy = action;
		error = '';
		try {
			const res = await callApi('entries', method, body);
			if (!res.ok) throw new Error();
			await refreshAll();
			dialog?.close();
		} catch {
			error = failure;
		} finally {
			busy = null;
		}
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		if (!editing) return;
		if (Number(editDate.slice(0, 4)) !== year) {
			error = L(`Kies een datum in ${year}.`, `Pick a date in ${year}.`);
			return;
		}
		if (isSport && !editSport) {
			error = L('Kies een sport.', 'Pick a sport.');
			return;
		}
		void send(
			'save',
			'PUT',
			{ id: editing.id, personId: person.id, metricId: editing.metric_id, entryDate: editDate, tags: isSport ? editSport : undefined },
			L('Opslaan is niet gelukt. Controleer je verbinding en probeer het opnieuw.', 'Saving failed. Check your connection and try again.')
		);
	}

	function remove() {
		if (!editing) return;
		const what = `${label(editing).name}, ${day(editing.entry_date)}`;
		if (!confirm(L(`Deze log verwijderen? (${what})`, `Delete this entry? (${what})`))) return;
		void send('delete', 'DELETE', { id: editing.id }, L('Verwijderen is niet gelukt. Controleer je verbinding en probeer het opnieuw.', 'Deleting failed. Check your connection and try again.'));
	}
</script>

<section class="card p-4 sm:p-5">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<h2 class="text-lg font-bold text-gray-900">{L('Alle logs', 'All entries')}</h2>
		{#if entries.length > 0}
			<div class="flex items-end gap-2">
				<div>
					<label for="log-date" class="mb-1 block text-sm text-gray-700">{L('Zoek op datum', 'Find by date')}</label>
					<input id="log-date" type="date" min="{year}-01-01" max="{year}-12-31" bind:value={onDate} class="field" />
				</div>
				{#if onDate}<button type="button" class="btn btn-quiet" onclick={() => (onDate = '')}>{L('Wis', 'Clear')}</button>{/if}
			</div>
		{/if}
	</div>

	{#if matching.length === 0}
		<p class="mt-3 text-gray-700">
			{onDate
				? L(`Niets gelogd op ${day(onDate)}.`, `Nothing logged on ${day(onDate)}.`)
				: L(`${person.name} heeft nog niets gelogd in ${year}.`, `${person.name} has not logged anything in ${year} yet.`)}
		</p>
	{:else}
		<ul class="mt-3 divide-y divide-gray-200 border-t border-gray-200">
			{#each onDate ? matching : matching.slice(0, shown) as entry (entry.id)}
				{const what = $derived(label(entry))}
				<li class="flex items-center gap-3 py-2">
					{#if entry.photo}
						<a href={resolve(`api/entries/${entry.id}/photo`)} target="_blank" rel="noopener" class="shrink-0">
							<img
								src={resolve(`api/entries/${entry.id}/photo?v=${entry.photo.slice(0, 8)}&small`)}
								alt={L(`Foto bij ${what.name}, ${day(entry.entry_date)}`, `Photo of ${what.name}, ${day(entry.entry_date)}`)}
								loading="lazy"
								class="size-12 rounded-lg object-cover"
							/>
						</a>
					{:else}
						<span class="grid w-12 shrink-0 place-items-center text-gray-700"><ActivityIcon {...what.icon} size="2.5rem" /></span>
					{/if}
					<div class="min-w-0 flex-1">
						<p class="truncate font-semibold text-gray-900">{what.name}</p>
						<p class="text-sm text-gray-600">{day(entry.entry_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
					</div>
					<button type="button" class="btn btn-quiet" aria-label={L(`Wijzig ${what.name}, ${day(entry.entry_date)}`, `Edit ${what.name}, ${day(entry.entry_date)}`)} onclick={() => edit(entry)}>
						{L('Wijzig', 'Edit')}
					</button>
				</li>
			{/each}
		</ul>
		{#if !onDate && matching.length > shown}
			<button type="button" class="btn btn-quiet mt-3 w-full" onclick={() => (shown += 25)}>
				{L('Meer laten zien', 'Show more')} ({num(matching.length - shown)})
			</button>
		{/if}
	{/if}
</section>

<dialog
	bind:this={dialog}
	aria-labelledby="edit-title"
	onclick={(e) => e.target === dialog && !busy && dialog?.close()}
	class="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-surface p-0 text-gray-800 backdrop:bg-black/60"
>
	{#if editing}
		{const metric = $derived(metricOf(editing))}
		<form class="space-y-4 p-5" novalidate onsubmit={save}>
			<div>
				<h2 id="edit-title" class="text-xl font-bold text-gray-900">{L('Log wijzigen', 'Edit entry')}</h2>
				<p class="text-gray-700"><ActivityIcon {...metric.icon} /> {metric.name}, {person.name}</p>
			</div>

			{#if isSport}
				<div>
					<label for="edit-sport" class="mb-1 block font-medium text-gray-900">{t.log.sport}</label>
					<select id="edit-sport" bind:value={editSport} class="field">
						{#if !isListedSport(editSport)}
							<option value={editSport}>{editSport ? sport(editSport).name : L('Kies een sport', 'Pick a sport')}</option>
						{/if}
						{#each groupedSports() as group}
							<optgroup label={L(sportGroupNl(group.label), group.label)}>
								{#each group.sports as s}<option value={s.value}>{t.sports[s.translationKey] ?? s.englishLabel}</option>{/each}
							</optgroup>
						{/each}
					</select>
				</div>
			{/if}

			<div>
				<label for="edit-date" class="mb-1 block font-medium text-gray-900">{t.log.when}</label>
				<input id="edit-date" type="date" min="{year}-01-01" max="{year}-12-31" bind:value={editDate} class="field" />
			</div>

			{#if error}<p role="alert" class="rounded-lg bg-danger-50 p-3 text-danger-800">{error}</p>{/if}

			<div class="flex flex-wrap gap-2">
				<button type="submit" class="btn btn-solid flex-1" disabled={busy !== null}>{busy === 'save' ? L('Opslaan…', 'Saving…') : t.save}</button>
				<button type="button" class="btn btn-quiet flex-1" disabled={busy !== null} onclick={() => dialog?.close()}>{t.cancel}</button>
				<button type="button" class="btn btn-danger w-full" disabled={busy !== null} onclick={remove}>
					{busy === 'delete' ? L('Verwijderen…', 'Deleting…') : L('Log verwijderen', 'Delete entry')}
				</button>
			</div>
		</form>
	{/if}
</dialog>
