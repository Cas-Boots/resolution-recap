<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { getLocale, getT } from '$lib/stores/locale.svelte';
	import {
		createEntryWithOfflineFallback,
		getPendingEntriesCount,
		initOfflineSupport,
		syncPendingEntries
	} from '$lib/stores/offlineQueue.svelte';
	import { translateMetric } from '$lib/i18n';
	import { canonicalSportTag, findSport, groupedSports } from '$lib/sports';
	import { localDateString, photoRequired } from '$lib/seasonRules';
	import PhotoInput from '$lib/components/PhotoInput.svelte';

	let { data }: { data: PageData } = $props();

	const t = $derived(getT());
	const locale = $derived(getLocale());
	const pending = $derived(getPendingEntriesCount());

	let goalInput = $state<number | null>(null);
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
		return new Date(`${date}T00:00:00`).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', {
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
		if (!goalInput || data.sportingMetricId === null) return;
		busy = true;
		error = '';
		try {
			const res = await fetch(`${base}/api/goals`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ personId: data.personId, metricId: data.sportingMetricId, target: goalInput })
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
		else error = t.log.saveFailed;
	}
</script>

<svelte:head><title>Resolution Recap</title></svelte:head>

{#snippet goalForm()}
	<form onsubmit={saveGoal} class="flex gap-2 mt-3">
		<input
			type="number"
			min="1"
			max="999"
			required
			bind:value={goalInput}
			aria-label={t.log.goalTitle}
			class="w-28 px-3 py-2 border rounded-lg text-center text-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
		/>
		<button type="submit" disabled={busy || !goalInput} class="px-4 py-2 bg-indigo-600 text-white rounded-lg disabled:opacity-50">
			{t.log.saveGoal}
		</button>
	</form>
{/snippet}

<div class="space-y-4">
	<div class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
		<h1 class="text-2xl font-bold text-gray-800 dark:text-white">{data.person.emoji} {data.person.name}</h1>
		{#if data.season}
			<p class="text-gray-500 dark:text-gray-400">{t.log.season} {data.season.year}</p>
		{/if}
	</div>

	{#if error}
		<p role="alert" class="bg-red-50 dark:bg-red-900/30 border border-red-200 rounded-xl p-3 text-sm text-red-700 dark:text-red-300">{error}</p>
	{/if}

	{#if !data.season}
		<p class="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-yellow-800">{t.log.noSeason}</p>
	{:else}
		{#if data.sportingMetricId !== null}
			<section class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-gray-800 dark:text-white">
				<h2 class="font-semibold">🎯 {t.log.goalTitle} {data.season.year}</h2>
				{#if data.goal === null}
					<p class="text-sm text-gray-600 dark:text-gray-300 mt-1">{t.log.goalIntro}</p>
					{@render goalForm()}
				{:else}
					<p class="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">{data.sportingCount} / {data.goal}</p>
					{#if editingGoal}
						{@render goalForm()}
					{/if}
				{/if}
				<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
					{#if data.goalLocked}
						<span>{data.goal === null ? t.log.goalOnce : t.log.goalFixed}</span>
					{:else if data.goalDeadline}
						<span>{t.log.goalUntil} {formatDate(data.goalDeadline)}</span>
					{/if}
					{#if data.goal !== null && !data.goalLocked && !editingGoal}
						<button
							type="button"
							class="underline text-indigo-600 dark:text-indigo-400"
							onclick={() => { goalInput = data.goal; editingGoal = true; }}
						>
							{t.log.changeGoal}
						</button>
					{/if}
				</div>
			</section>
		{/if}

		{#if !needsGoal}
			<form onsubmit={submit} class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 space-y-5">
				<div role="group" aria-label={t.log.what}>
					<p class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t.log.what}</p>
					<div class="flex flex-wrap gap-2">
						{#each data.metrics as metric}
							<button
								type="button"
								aria-pressed={metricId === metric.id}
								onclick={() => (metricId = metric.id)}
								class="px-4 py-2.5 text-sm font-medium rounded-xl border-2 {metricId === metric.id
									? 'bg-indigo-600 text-white border-indigo-600'
									: 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-100 border-gray-200 dark:border-gray-500'}"
							>
								{translateMetric(metric.name, locale, metric.name_nl)}
							</button>
						{/each}
					</div>
				</div>

				{#if isSporting}
					<label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
						{t.log.sport}
						<select
							bind:value={sport}
							class="mt-2 w-full px-3 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-700 dark:text-white"
						>
							<option value="" disabled>…</option>
							{#each groupedSports() as group}
								<optgroup label={group.label}>
									{#each group.sports as s}
										<option value={s.value}>{s.emoji} {t.sports[s.translationKey] ?? s.englishLabel}</option>
									{/each}
								</optgroup>
							{/each}
						</select>
					</label>
				{/if}

				<label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
					{t.log.when}
					<input
						type="date"
						required
						bind:value={entryDate}
						min="{data.season.year}-01-01"
						max={maxDate}
						class="mt-2 w-full px-3 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white"
					/>
				</label>

				{#if needsPhoto}
					<PhotoInput bind:photo />
				{/if}

				<button
					type="submit"
					disabled={!canSubmit}
					class="w-full py-4 bg-indigo-600 text-white text-lg font-semibold rounded-xl disabled:opacity-50"
				>
					{busy ? '…' : t.log.submit}
				</button>
				{#if message}
					<p role="status" class="text-sm text-green-700 dark:text-green-300">✅ {message}</p>
				{/if}
				{#if pending > 0}
					<p class="text-sm text-amber-700 dark:text-amber-300">⏳ {pending} {t.log.waiting}</p>
				{/if}
			</form>
		{/if}

		{#if data.entries.length > 0}
			<section class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-gray-800 dark:text-white">
				<h2 class="font-semibold mb-3">{t.log.mine}</h2>
				<ul class="divide-y dark:divide-gray-700">
					{#each data.entries as entry (entry.id)}
						<li class="py-3 flex items-center gap-3">
							{#if entry.hasPhoto}
								<a href="{base}/api/entries/{entry.id}/photo" target="_blank" rel="noopener">
									<img src="{base}/api/entries/{entry.id}/photo" alt={t.log.photo} loading="lazy" class="w-12 h-12 object-cover rounded-lg" />
								</a>
							{/if}
							<div class="flex-1 min-w-0">
								<div class="truncate">{entry.tags && entry.metric_id === data.sportingMetricId ? sportLabel(entry.tags) : metricLabel(entry.metric_id)}</div>
								<div class="text-sm text-gray-500 dark:text-gray-400">{formatDate(entry.entry_date)}</div>
							</div>
							<button type="button" onclick={() => remove(entry.id)} class="text-sm text-red-600 dark:text-red-400 underline">
								{t.log.delete}
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>
