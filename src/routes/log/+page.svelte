<script lang="ts">
	import ActivityIcon from '$lib/components/ActivityIcon.svelte';
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import {
		initOfflineSupport,
		syncPendingEntries
	} from '$lib/stores/offlineQueue.svelte';
	import { translateMetric } from '$lib/i18n';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { goalChance } from '$lib/forecast';
	import { MAX_GOAL, parseGoal, seasonDayOfYear } from '$lib/seasonRules';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import AddLogin from '$lib/components/AddLogin.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tally from '$lib/components/Tally.svelte';
	import NotifyCard from '$lib/components/NotifyCard.svelte';
	import LogForm from './LogForm.svelte';
	import PhotoRequest from './PhotoRequest.svelte';
	import AvatarEditor from '$lib/components/AvatarEditor.svelte';
	import PhotoButtons from '$lib/components/PhotoButtons.svelte';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import { MAX_PHOTOS } from '$lib/feed';
	import Account from './Account.svelte';
	import ChangePin from './ChangePin.svelte';

	let { data }: { data: PageData } = $props();

	const t = $derived(getT());
	const locale = $derived(getLocale());

	let goalInput = $state('');
	const newGoal = $derived(parseGoal(goalInput));
	/** What last year says about the goal that is typed in. Without an own last year there is nothing to say. */
	const goalAdvice = $derived.by(() => {
		if (!newGoal || !data.previous || !data.season) return '';
		const { year } = data.previous;
		const chance = Math.round(goalChance({ count: data.sportingCount, dayOfYear: seasonDayOfYear(data.season.year), year: data.season.year, usual: data.usual }, newGoal) * 100);
		if (chance > 90) return L(`Sport je zoals in ${year}, dan haal je dit bijna zeker. Durf je hoger?`, `If you go on like in ${year}, you will almost certainly make this. Dare to aim higher?`);
		if (chance < 20) return L(`Dat is een flinke stap vanaf ${year}. Het kan, als je vaker gaat dan toen.`, `That is a big step up from ${year}. You can do it if you go more often than you did then.`);
		return L(`Sport je zoals in ${year}, dan is de kans ${chance}% dat je dit haalt.`, `If you go on like in ${year}, your chance to make this is ${chance}%.`);
	});
	let editingGoal = $state(false);
	let showAll = $state(false);
	let busy = $state(false);
	let error = $state('');

	const needsGoal = $derived(data.sportingMetricId !== null && data.goal === null);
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
		return found ? (t.sports[found.translationKey] ?? found.englishLabel) : tag;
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

	// --- More photos for something that is already logged ---
	let adder: PhotoButtons | undefined = $state();
	let addTo = $state<PageData['entries'][number] | null>(null);
	function addPhotos(entry: PageData['entries'][number]) {
		addTo = entry;
		adder?.openCamera();
	}
	async function sendPhoto(photo: string) {
		if (!addTo) return;
		error = '';
		const res = await fetch(`${base}/api/entries/${addTo.id}/photo`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ photo })
		}).catch(() => null);
		if (res?.ok) await invalidateAll();
		else error = L('De foto is niet verstuurd. Controleer je internet en probeer het opnieuw.', 'The photo was not sent. Check your internet and try again.');
	}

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
				{goalAdvice}
			</p>
		{/if}
		</div>
	</form>
{/snippet}

<PageHeader title={data.person.name} person={data.person} subtitle={data.season && data.goal === null ? `${t.log.season} ${data.season.year}` : undefined}>
	{#if data.season && data.goal !== null}
		<p class="mt-3 flex items-center gap-x-3">
			<span class="score text-5xl">{data.sportingCount}</span>
			<span class="leading-snug">
				{L(`van de ${data.goal} keer gesport in ${data.season.year}.`, `of ${data.goal} sessions in ${data.season.year}.`)}
				<strong class="block">{progress}</strong>
			</span>
		</p>
		<Tally count={data.sportingCount} target={data.goal} size={16} class="mt-3" />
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
			<LogForm {data} year={data.season.year} />
			<NotifyCard inviting />

			<section class="card p-4 sm:p-6">
				<h2 class="text-lg font-bold">{L('Jouw logs', 'Your entries')}</h2>
				{#if data.entries.length === 0}
					<p class="mt-1 text-gray-600">{L('Nog niets gelogd. Je eerste streepje zet je hierboven.', 'Nothing logged yet. Add your first mark above.')}</p>
				{:else}
					<ul class="mt-2 divide-y divide-gray-200">
						{#each showAll ? data.entries : data.entries.slice(0, 5) as entry (entry.id)}
							<li class="py-2 flex items-center gap-3">
								{#if entry.photos.length > 0}
									<a href="{base}/api/entries/{entry.id}/photo?v={entry.photos[0]}" target="_blank" rel="noopener">
										<img src="{base}/api/entries/{entry.id}/photo?v={entry.photos[0]}&small" alt={L(`Foto van ${formatDate(entry.entry_date)}`, `Photo of ${formatDate(entry.entry_date)}`)} loading="lazy" class="w-14 h-14 object-cover rounded" />
									</a>
								{/if}
								<div class="flex-1 min-w-0">
									<p class="font-medium truncate"><ActivityIcon sport={entry.metric_id === data.sportingMetricId ? entry.tags : null} metric={data.metrics.find((m) => m.id === entry.metric_id)} /> {entry.tags && entry.metric_id === data.sportingMetricId ? sportLabel(entry.tags) : metricLabel(entry.metric_id)}</p>
									<p class="text-gray-600">{formatDate(entry.entry_date)}{entry.photos.length > 1 ? L(`, ${entry.photos.length} foto’s`, `, ${entry.photos.length} photos`) : ''}</p>
									{#if entry.votedOut}<p class="font-semibold text-danger-700">{L('Telt niet mee: de groep stemde tegen', 'Does not count: the group voted against')}</p>{/if}
								</div>
								{#if entry.photos.length < MAX_PHOTOS}
									<button
										type="button"
										onclick={() => addPhotos(entry)}
										aria-label={L(`Foto toevoegen aan ${formatDate(entry.entry_date)}`, `Add a photo to ${formatDate(entry.entry_date)}`)}
										class="grid place-items-center w-11 h-11 rounded-lg hover:bg-gray-100"
									>
										<ImagePlus size={20} aria-hidden="true" />
									</button>
								{/if}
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
					{#if !showAll && data.entries.length > 5}
						<button type="button" class="btn btn-quiet mt-2 w-full" onclick={() => (showAll = true)}>{L('Meer logs tonen', 'Show more entries')}</button>
					{/if}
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
	<AddLogin />
	<Account />
</div>
<PhotoButtons bind:this={adder} onphoto={(photo) => void sendPhoto(photo)} onfail={() => (error = t.log.photoFailed)} hidden max={MAX_PHOTOS - (addTo?.photos.length ?? 0)} />
