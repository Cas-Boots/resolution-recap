<script lang="ts">
	import ActivityIcon from '$lib/components/ActivityIcon.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { base } from '$app/paths';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { createEntryWithOfflineFallback, initOfflineSupport } from '$lib/stores/offlineQueue.svelte';
	import { pushAchievementCelebrations, type AchievementCelebration } from '$lib/stores/celebrations.svelte';
	import { translateMetric } from '$lib/i18n';
	import { sportFirst } from '$lib/metrics';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { localDateString, photoRequired } from '$lib/seasonRules';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import PhotoInput from '$lib/components/PhotoInput.svelte';
	import SportPicker from '$lib/components/SportPicker.svelte';

	let { data }: { data: PageData } = $props();

	const t = $derived(getT());
	const year = $derived(data.season?.year);
	const firstDay = $derived(`${year}-01-01`);
	const today = localDateString();
	// Nothing can be logged ahead of time
	const lastDay = $derived(today < `${year}-12-31` ? today : `${year}-12-31`);
	const needsPhoto = $derived(!!year && photoRequired(year));

	let personId = $state<number | null>(null);
	let metricId = $state<number | null>(null);
	// svelte-ignore state_referenced_locally
	let entryDate = $state(data.season && !today.startsWith(String(data.season.year)) ? `${data.season.year}-12-31` : today);
	let photo = $state<string | null>(null);
	let notes = $state('');
	let sport = $state('');
	let recentSports = $state<string[]>([]);
	let busy = $state(false);
	let error = $state('');
	let duplicate = $state('');
	let added = $state<{ id: number | null; text: string } | null>(null);

	const person = $derived(data.people?.find((p) => p.id === personId));
	const metric = $derived(data.metrics?.find((m) => m.id === metricId));
	const isSporting = $derived(metric?.name.toLowerCase() === 'sporting');
	const ready = $derived(!!person && !!metric && !!entryDate && (!isSporting || !!sport) && (!needsPhoto || !!photo));

	const metricLabel = (m: { name: string; name_nl?: string | null }) => translateMetric(m.name, getLocale(), m.name_nl);
	const formatDate = (date: string) =>
		new Date(`${date}T00:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });

	const shortcuts = $derived(
		[L('Vandaag', 'Today'), L('Gisteren', 'Yesterday'), L('Eergisteren', '2 days ago')]
			.map((label, daysAgo) => {
				const date = new Date();
				date.setDate(date.getDate() - daysAgo);
				return { label, date: localDateString(date) };
			})
			.filter(({ date }) => date >= firstDay && date <= lastDay)
	);

	onMount(() => initOfflineSupport() ?? undefined);

	$effect(() => {
		duplicate = '';
		if (!personId || !metricId || !entryDate) return;
		const query = new URLSearchParams({ personId: String(personId), metricId: String(metricId), entryDate });
		const abort = new AbortController();
		// Only a hint, so a failed check must not stand in the way of logging
		fetch(`${base}/api/entries/check-duplicate?${query}`, { cache: 'no-store', signal: abort.signal })
			.then((res) => (res.ok ? res.json() : null))
			.then((result) => {
				if (!result?.isDuplicate) return;
				const tag = result.existing?.tags ? findSport(canonicalSportTag(result.existing.tags)) : undefined;
				duplicate = tag ? (t.sports[tag.translationKey] ?? tag.englishLabel).toLowerCase() : metricLabel(metric!).toLowerCase();
			})
			.catch(() => {});
		return () => abort.abort();
	});

	$effect(() => {
		recentSports = [];
		if (!personId) return;
		const abort = new AbortController();
		fetch(`${base}/api/entries?personId=${personId}&limit=20`, { signal: abort.signal })
			.then((res) => (res.ok ? res.json() : []))
			.then((entries: { tags?: string | null }[]) => (recentSports = entries.flatMap((e) => (e.tags ? [e.tags] : []))))
			.catch(() => {});
		return () => abort.abort();
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!ready || !person || !metric || busy) return;
		busy = true;
		error = '';
		added = null;
		try {
			const result = await createEntryWithOfflineFallback(
				person.id,
				metric.id,
				entryDate,
				notes.trim() || undefined,
				isSporting ? sport : undefined,
				photo ? [photo] : undefined
			);
			if (!result.success) {
				error = t.log.saveFailed;
				return;
			}
			const saved = result.data as { id?: number; newAchievements?: AchievementCelebration[] } | undefined;
			if (saved?.newAchievements) pushAchievementCelebrations(person.id, person.name, saved.newAchievements);
			const what = `${person.name}: ${metricLabel(metric).toLowerCase()}, ${formatDate(entryDate)}`;
			added = { id: saved?.id ?? null, text: result.offline ? `${what}. ${t.log.savedOffline}` : what };
			// Keep the date: catching up usually means several entries for one day
			personId = null;
			metricId = null;
			sport = '';
			notes = '';
			photo = null;
			scrollTo({ top: 0, behavior: 'smooth' });
			if (!result.offline) await invalidateAll();
		} catch {
			error = t.log.saveFailed;
		} finally {
			busy = false;
		}
	}

	async function undo() {
		if (!added?.id) return;
		const res = await fetch(`${base}/api/entries`, {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: added.id })
		}).catch(() => null);
		if (!res?.ok) {
			error = L('Ongedaan maken is niet gelukt. Probeer het opnieuw.', 'Undo failed. Try again.');
			return;
		}
		added = null;
		await invalidateAll();
	}
</script>

<PageHeader title={L('Log toevoegen', 'Add an entry')} subtitle={L('Ook voor een andere dag dan vandaag.', 'Also for a day other than today.')} />

{#if !data.season}
	<p class="card p-6">{t.log.noSeason}</p>
{:else}
	{#if added}
		<div class="card mb-4 p-4 flex flex-wrap items-center gap-3" role="status">
			<p class="flex-1 min-w-48"><strong>{L('Gelogd.', 'Logged.')}</strong> {added.text}</p>
			{#if added.id}
				<button type="button" onclick={undo} class="btn btn-quiet btn-sm">{L('Ongedaan maken', 'Undo')}</button>
			{/if}
		</div>
	{/if}

	<form onsubmit={submit} class="card p-4 sm:p-6 space-y-7 max-w-2xl">
		<fieldset>
			<legend class="font-semibold mb-2">{L('Wie?', 'Who?')}</legend>
			<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
				{#each data.people ?? [] as p (p.id)}
					<button type="button" class="chip" aria-pressed={personId === p.id} onclick={() => (personId = p.id)}>
						<Avatar name={p.name} emoji={p.emoji} />
						<span class="truncate">{p.name}</span>
					</button>
				{/each}
			</div>
		</fieldset>

		<fieldset>
			<legend class="font-semibold mb-2">{t.log.what}</legend>
			<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
				{#each sportFirst(data.metrics ?? []) as m (m.id)}
					<button type="button" class="chip" aria-pressed={metricId === m.id} onclick={() => (metricId = m.id)}>
						<ActivityIcon metric={m} size="2.4rem" />
						<span class="truncate">{metricLabel(m)}</span>
					</button>
				{/each}
			</div>
		</fieldset>

		{#if isSporting}<SportPicker bind:sport recent={recentSports} />{/if}

		<div>
			<label for="date" class="block font-semibold mb-2">{t.log.when}</label>
			{#if shortcuts.length > 0}
				<div class="flex flex-wrap gap-2 mb-2">
					{#each shortcuts as s}
						<button type="button" class="chip" aria-pressed={entryDate === s.date} onclick={() => (entryDate = s.date)}>{s.label}</button>
					{/each}
				</div>
			{/if}
			<input type="date" id="date" required bind:value={entryDate} min={firstDay} max={lastDay} class="field" />
		</div>

		{#if needsPhoto}<PhotoInput bind:photo />{/if}

		<div>
			<label for="notes" class="block font-semibold mb-2">{L('Notitie (mag leeg blijven)', 'Note (optional)')}</label>
			<textarea id="notes" bind:value={notes} rows="2" class="field"></textarea>
		</div>

		{#if duplicate}
			<p class="rounded-lg bg-gold-50 text-gold-800 p-3">
				{L(
					`${person?.name} heeft op deze dag al een log voor ${duplicate}. Voeg alleen toe als dit een tweede keer is.`,
					`${person?.name} already has an entry for ${duplicate} on this day. Only add it if this is a second time.`
				)}
			</p>
		{/if}
		{#if error}<p role="alert" class="rounded-lg bg-danger-50 text-danger-700 p-3">{error}</p>{/if}

		<button type="submit" disabled={!ready || busy} class="btn btn-solid w-full h-14 text-lg">
			{busy ? L('Opslaan…', 'Saving…') : L('Log toevoegen', 'Add entry')}
		</button>
	</form>
{/if}
