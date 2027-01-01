<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import {
		createEntryWithOfflineFallback,
		getPendingEntriesCount,
		initOfflineSupport,
		syncPendingEntries
	} from '$lib/stores/offlineQueue.svelte';
	import { translateMetric } from '$lib/i18n';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { metricEmoji, sportFirst } from '$lib/metrics';
	import { localDateString, MAX_GOAL, parseGoal, photoRequired } from '$lib/seasonRules';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tally from '$lib/components/Tally.svelte';
	import SportPicker from '$lib/components/SportPicker.svelte';
	import PhotoInput from '$lib/components/PhotoInput.svelte';
	import PhotoRequest from './PhotoRequest.svelte';
	import AvatarEditor from '$lib/components/AvatarEditor.svelte';
	import ChangePin from './ChangePin.svelte';

	let { data }: { data: PageData } = $props();

	const t = $derived(getT());
	const locale = $derived(getLocale());
	const pending = $derived(getPendingEntriesCount());

	let goalInput = $state('');
	const newGoal = $derived(parseGoal(goalInput));
	let editingGoal = $state(false);
	let metricId = $state<number | null>(null);
	let sport = $state('');
	let entryDate = $state(localDateString());
	let photo = $state<string | null>(null);
	let busy = $state(false);
	let message = $state('');
	let error = $state('');

	const isSporting = $derived(metricId !== null && metricId === data.sportingMetricId);
	const needsPhoto = $derived(!!data.season && photoRequired(data.season.year));
	const needsGoal = $derived(data.sportingMetricId !== null && data.goal === null);
	const canSubmit = $derived(
		!busy && metricId !== null && !!entryDate && (!isSporting || !!sport) && (!needsPhoto || !!photo)
	);
	const maxDate = $derived(
		data.season && localDateString() > `${data.season.year}-12-31` ? `${data.season.year}-12-31` : localDateString()
	);

	onMount(() => {
		const cleanup = initOfflineSupport();
		const onSynced = () => void invalidateAll();
		window.addEventListener('offline-sync-complete', onSynced);
		void syncPendingEntries().then((r) => {
			if (r.synced > 0) onSynced();
		});
		return () => {
			cleanup?.();
			window.removeEventListener('offline-sync-complete', onSynced);
		};
	});

	function formatDate(date: string): string {
		return new Date(`${date}T00:00:00`).toLocaleDateString(getDateLocale(), {
			day: 'numeric',
			month: 'long'
		});
	}

	function metricLabel(id: number): string {
		const metric = data.metrics.find((m) => m.id === id);
		return metric ? translateMetric(metric.name, locale, metric.name_nl) : '';
	}

	function sportLabel(tag: string): string {
		const found = findSport(canonicalSportTag(tag));
		return found ? `${found.emoji} ${t.sports[found.translationKey] ?? found.englishLabel}` : tag;
	}

	async function saveGoal(event: SubmitEvent) {
		event.preventDefault();
		if (!newGoal || data.sportingMetricId === null) return;
		if (data.goalLocked && !confirm(L(`Je doel van ${newGoal} is meteen definitief. Klopt het?`, `Your goal of ${newGoal} is final right away. Is it correct?`))) return;
		busy = true;
		error = '';
		try {
			const res = await fetch(`${base}/api/goals`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ personId: data.personId, metricId: data.sportingMetricId, target: newGoal })
			});
			if (!res.ok) error = t.log.saveFailed;
			else editingGoal = false;
			await invalidateAll();
		} catch {
			error = t.log.saveFailed;
		} finally {
			busy = false;
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!canSubmit || metricId === null) return;
		busy = true;
		error = '';
		message = '';
		try {
			const result = await createEntryWithOfflineFallback(
				data.personId,
				metricId,
				entryDate,
				undefined,
				isSporting ? sport : undefined,
				photo ?? undefined
			);
			if (!result.success) {
				error = t.log.saveFailed;
				return;
			}
			message = result.offline ? t.log.savedOffline : t.log.saved;
			photo = null;
			sport = '';
			if (!result.offline) await invalidateAll();
		} catch {
			error = t.log.saveFailed;
		} finally {
			busy = false;
		}
	}

	async function remove(id: number) {
		if (!confirm(t.log.confirmDelete)) return;
		const res = await fetch(`${base}/api/entries`, {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id })
		}).catch(() => null);
		if (res?.ok) await invalidateAll();
		else error = L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting failed. Try again.');
	}

	const recentSports = $derived(data.entries.flatMap((e) => (e.tags && e.metric_id === data.sportingMetricId ? [e.tags] : [])));
	const left = $derived(data.goal === null ? 0 : data.goal - data.sportingCount);
	const progress = $derived(
		left > 0
			? L(`Nog ${left} te gaan.`, `${left} to go.`)
			: left === 0
				? L('Doel gehaald!', 'Goal reached!')
				: L(`Doel gehaald, met ${-left} extra.`, `Goal reached, plus ${-left} more.`)
	);
</script>

{#snippet goalForm()}
	<form onsubmit={saveGoal} class="mt-4">
		<label for="goal" class="block font-semibold mb-2">{L('Aantal keer sporten', 'Number of sessions')}</label>
		<div class="flex gap-2">
			<input id="goal" type="text" inputmode="numeric" autocomplete="off" required bind:value={goalInput} aria-invalid={goalInput.trim() && !newGoal ? true : undefined} aria-describedby="goal-hint" class="field score !w-32 h-14 text-3xl text-center" />
			<button type="submit" disabled={busy || !newGoal} class="btn btn-solid h-14 flex-1 sm:flex-none">{L('Doel opslaan', 'Save goal')}</button>
		</div>
		<div id="goal-hint" role="status">
		{#if goalInput.trim() && !newGoal}
			<p class="mt-2 text-danger-700 font-medium">{L(`Vul een heel getal in van 1 tot en met ${MAX_GOAL}.`, `Enter a whole number from 1 to ${MAX_GOAL}.`)}</p>
		{:else if newGoal}
			<p class="mt-2 text-gray-600">
				{L('Dat is gemiddeld', 'That is about')}
				{(newGoal / 52).toLocaleString(getDateLocale(), { maximumFractionDigits: 1 })}
				{L('keer per week.', 'times a week.')}
			</p>
		{/if}
		</div>
	</form>
{/snippet}

<PageHeader title={data.person.name} person={data.person} subtitle={data.season ? `${t.log.season} ${data.season.year}` : undefined}>
	{#if data.season && data.goal !== null}
		<p class="mt-5 flex flex-wrap items-baseline gap-x-3">
			<span class="score text-6xl">{data.sportingCount}</span>
			<span class="text-lg">{L('van de', 'of')} {data.goal} {L('keer gesport.', 'sessions.')} {progress}</span>
		</p>
		<Tally count={data.sportingCount} target={data.goal} size={20} class="mt-4" />
	{/if}
</PageHeader>

<div class="space-y-4">
	{#if error}<p role="alert" class="rounded-lg bg-danger-50 text-danger-700 p-3">{error}</p>{/if}

	{#if !data.season}
		<p class="card p-6">{t.log.noSeason}</p>
	{:else}
		{#if needsGoal}
			<section class="card p-4 sm:p-6">
				<h2 class="text-xl font-extrabold">{t.log.goalTitle} {data.season.year}</h2>
				<p class="mt-1 text-gray-600">{t.log.goalIntro}</p>
				{#if data.previous}<p class="mt-2 font-medium">{L(`In ${data.previous.year} sportte je ${data.previous.count} keer.`, `In ${data.previous.year} you worked out ${data.previous.count} times.`)}</p>{/if}
				{@render goalForm()}
				<p class="mt-4 text-gray-600">
					{#if data.goalLocked}{t.log.goalOnce}{:else if data.goalDeadline}{t.log.goalUntil} {formatDate(data.goalDeadline)}.{/if}
				</p>
			</section>
		{:else}
			{#each data.photoRequests as request (request.id)}
				<PhotoRequest
					{request}
					label={request.tags && request.metric_id === data.sportingMetricId ? sportLabel(request.tags) : metricLabel(request.metric_id)}
					date={formatDate(request.entry_date)}
				/>
			{/each}
			<form onsubmit={submit} class="card p-4 sm:p-6 space-y-7">
				<fieldset>
					<legend class="font-semibold mb-2">{t.log.what}</legend>
					<div class="grid grid-cols-2 gap-2">
						{#each sportFirst(data.metrics) as metric (metric.id)}
							<button type="button" class="chip" aria-pressed={metricId === metric.id} onclick={() => (metricId = metric.id)}>
								<span aria-hidden="true">{metricEmoji(metric.name, metric.emoji)}</span>
								<span class="truncate">{translateMetric(metric.name, locale, metric.name_nl)}</span>
							</button>
						{/each}
					</div>
				</fieldset>

				{#if isSporting}<SportPicker bind:sport recent={recentSports} />{/if}

				<div>
					<label for="date" class="block font-semibold mb-2">{t.log.when}</label>
					<input id="date" type="date" required bind:value={entryDate} min="{data.season.year}-01-01" max={maxDate} class="field" />
				</div>

				{#if needsPhoto}<PhotoInput bind:photo />{/if}

				<button type="submit" disabled={!canSubmit} class="btn btn-solid w-full h-14 text-lg">
					{busy ? L('Opslaan…', 'Saving…') : t.log.submit}
				</button>
				<div role="status" class="empty:hidden">
					{#if message}<p class="font-semibold text-brand-700">{message}</p>{/if}
					{#if pending > 0}<p class="text-gray-600">{pending} {t.log.waiting}</p>{/if}
				</div>
			</form>

			<section class="card p-4 sm:p-6">
				<h2 class="text-lg font-bold">{L('Jouw logs', 'Your entries')}</h2>
				{#if data.entries.length === 0}
					<p class="mt-1 text-gray-600">{L('Nog niets gelogd. Je eerste streepje zet je hierboven.', 'Nothing logged yet. Add your first mark above.')}</p>
				{:else}
					<ul class="mt-2 divide-y divide-gray-200">
						{#each data.entries as entry (entry.id)}
							<li class="py-2 flex items-center gap-3">
								{#if entry.hasPhoto}
									<a href="{base}/api/entries/{entry.id}/photo" target="_blank" rel="noopener">
										<img src="{base}/api/entries/{entry.id}/photo" alt={L(`Foto van ${formatDate(entry.entry_date)}`, `Photo of ${formatDate(entry.entry_date)}`)} loading="lazy" class="w-14 h-14 object-cover rounded" />
									</a>
								{/if}
								<div class="flex-1 min-w-0">
									<p class="font-medium truncate">{entry.tags && entry.metric_id === data.sportingMetricId ? sportLabel(entry.tags) : metricLabel(entry.metric_id)}</p>
									<p class="text-gray-600">{formatDate(entry.entry_date)}</p>
								</div>
								<button
									type="button"
									onclick={() => remove(entry.id)}
									aria-label={L(`Log van ${formatDate(entry.entry_date)} verwijderen`, `Delete entry of ${formatDate(entry.entry_date)}`)}
									class="grid place-items-center w-11 h-11 rounded-lg text-danger-700 hover:bg-danger-50"
								>
									<Trash2 size={20} aria-hidden="true" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			{#if data.goal !== null}
				<section class="card p-4 sm:p-6">
					<h2 class="text-lg font-bold">{L('Je doel', 'Your goal')}: {data.goal}</h2>
					{#if data.goalLocked}
						<p class="mt-1 text-gray-600">{t.log.goalFixed}</p>
					{:else}
						{#if data.goalDeadline}<p class="mt-1 text-gray-600">{t.log.goalUntil} {formatDate(data.goalDeadline)}.</p>{/if}
						{#if editingGoal}
							{@render goalForm()}
						{:else}
							<button type="button" class="btn btn-quiet mt-3" onclick={() => { goalInput = String(data.goal ?? ''); editingGoal = true; }}>{t.log.changeGoal}</button>
						{/if}
					{/if}
				</section>
			{/if}
		{/if}
	{/if}
	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold mb-3">{L('Je profielfoto', 'Your profile photo')}</h2>
		<AvatarEditor person={{ id: data.personId, ...data.person }} />
	</section>
	<ChangePin />
</div>
