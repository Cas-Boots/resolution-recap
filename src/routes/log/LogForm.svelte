<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { invalidateAll, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { translateMetric } from '$lib/i18n';
	import { isCake, metricEmoji } from '$lib/metrics';
	import { localDateString, photoRequired } from '$lib/seasonRules';
	import { canonicalSportTag, findSport, groupedSports, isListedSport, sportGroupNl, type SportEntry } from '$lib/sports';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { createEntryWithOfflineFallback, getPendingEntriesCount, removeFromQueue } from '$lib/stores/offlineQueue.svelte';
	import { FEED_DAYS, MAX_CAPTION } from '$lib/feed';
	import { photoIsDark } from '$lib/photo';
	import { noEdits, renderPhoto, textOf } from '$lib/photoEdit';
	import NewSport from '$lib/components/NewSport.svelte';
	import PhotoEditor from '$lib/components/PhotoEditor.svelte';
	import PhotoButtons from '$lib/components/PhotoButtons.svelte';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import type { PageData } from './$types';

	let { data, year }: { data: PageData; year: number } = $props();

	const DRAFT = 'log-draft';
	const t = $derived(getT());
	const needsPhoto = $derived(photoRequired(year));
	const pending = $derived(getPendingEntriesCount());

	// --- What ---
	/** `sport` is a known sport, the name of a new one, or '' for a metric without sports such as cake */
	type Choice = { metricId: number; sport: string };
	let choice = $state<Choice | null>(null);
	let newSport: NewSport;

	const sports = $derived(data.sportTiles.flatMap((value) => findSport(value) ?? []));
	const others = $derived(data.metrics.filter((m) => m.id !== data.sportingMetricId));
	const otherSport = $derived(
		choice?.sport && !data.sportTiles.includes(choice.sport) ? { emoji: findSport(choice.sport)?.emoji ?? '🏅' } : null
	);
	const sportName = (s: SportEntry) => t.sports[s.translationKey] ?? s.englishLabel;
	/** Without the part in brackets, which does not fit on a tile */
	const shortName = (s: SportEntry) => sportName(s).replace(/ \(.*\)$/, '');
	const choiceName = $derived.by(() => {
		if (!choice) return '';
		const sport = findSport(choice.sport);
		if (sport) return shortName(sport);
		if (choice.sport) return choice.sport;
		const metric = data.metrics.find((m) => m.id === choice!.metricId);
		if (!metric) return '';
		return isCake(metric.name) ? L('Taart', 'Cake') : translateMetric(metric.name, getLocale(), metric.name_nl);
	});

	const choiceEmoji = $derived.by(() => {
		if (choice?.sport) return findSport(choice.sport)?.emoji ?? '🏅';
		const metric = data.metrics.find((m) => m.id === choice?.metricId);
		return metric ? metricEmoji(metric.name, metric.emoji) : '';
	});

	function choose(metricId: number, sport = '') {
		choice = { metricId, sport };
		error = '';
		done = null;
	}

	// --- When ---
	const firstDay = $derived(`${year}-01-01`);
	const lastDay = $derived(`${year}-12-31`);
	let today = $state(localDateString());
	const yesterday = $derived.by(() => {
		const date = new Date(`${today}T12:00:00`);
		date.setDate(date.getDate() - 1);
		return localDateString(date);
	});
	const maxDay = $derived(today > lastDay ? lastDay : today);
	// svelte-ignore state_referenced_locally
	let day = $state(maxDay);
	/** The day was chosen by hand, so a photo may no longer change it */
	let dayChosen = $state(false);
	let dayFromPhoto = $state(false);

	const inSeason = (date: string) => date >= firstDay && date <= maxDay;
	const quickDays = $derived(
		[
			{ date: today, label: L('Vandaag', 'Today') },
			{ date: yesterday, label: L('Gisteren', 'Yesterday') }
		].filter((d) => inSeason(d.date))
	);
	const otherDay = $derived(!quickDays.some((d) => d.date === day));
	const dayName = $derived(
		quickDays.find((d) => d.date === day)?.label ??
			new Date(`${day}T00:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
	);

	function setDay(date: string) {
		if (!inSeason(date)) return;
		day = date;
		dayChosen = true;
		dayFromPhoto = false;
	}

	const already = $derived(
		choice
			? data.entries.filter(
					(e) => e.entry_date === day && e.metric_id === choice!.metricId && (!choice!.sport || canonicalSportTag(e.tags ?? '') === canonicalSportTag(choice!.sport))
				).length
			: 0
	);

	const alreadyText = $derived(
		L(`${choiceName} staat er op deze dag al ${already === 1 ? 'een keer' : `${already} keer`} in.`, `${choiceName} is already in ${already === 1 ? 'once' : `${already} times`} on this day.`)
	);

	// --- Photo ---
	/** As taken; what was put on it stays apart until it is posted */
	let photo = $state<string | null>(null);
	let edits = $state(noEdits());
	let editor: PhotoEditor | undefined = $state();
	let thumbnail = $state<string | null>(null);
	let dark = $state(false);
	let viewer: HTMLDialogElement | undefined = $state();

	/** The photo came first: choose what it shows right under it */
	let chooseHere = $state(false);
	let takenAt = $state('');
	let buttons: PhotoButtons | undefined = $state();

	function onphoto(chosen: string, takenOn: string | null, live = false) {
		if (!viewer?.open) chooseHere = !choice;
		takenAt = live ? new Date().toLocaleTimeString(getDateLocale(), { hour: '2-digit', minute: '2-digit' }) : '';
		photo = thumbnail = chosen;
		edits = noEdits();
		error = '';
		done = null;
		dark = false;
		void photoIsDark(chosen).then((isDark) => (dark = isDark));
		// Show it large right away: this photo is the proof
		if (!viewer?.open) viewer?.showModal();
		if (takenOn && !dayChosen && takenOn !== day && inSeason(takenOn)) {
			day = takenOn;
			dayFromPhoto = true;
		}
	}
	function makeThumbnail() {
		editor?.finish();
		if (photo) void renderPhoto(photo, edits).then((made) => (thumbnail = made)).catch(() => (thumbnail = photo));
	}
	const proofTip = $derived.by(() => {
		const metric = data.metrics.find((m) => m.id === choice?.metricId);
		if (metric && isCake(metric.name)) return L('Zet je taart erop.', 'Get your cake in it.');
		return L('Laat zien wat je doet of waar je bent.', 'Show what you do or where you are.');
	});
	const onfail = () => {
		viewer?.close();
		error = t.log.photoFailed;
	};

	// --- Save and undo ---
	type Done = { choice: Choice; day: string; photo: string | null; edits: ReturnType<typeof noEdits>; name: string; id: number | null; queueId: string | null };
	let done = $state.raw<Done | null>(null);
	let busy = $state(false);
	let error = $state('');

	async function save() {
		if (!choice || busy || (needsPhoto && !photo)) return;
		busy = true;
		error = '';
		editor?.finish();
		const saved = { choice, day, photo, edits: $state.snapshot(edits), name: choiceName };
		try {
			const posted = photo ? await renderPhoto(photo, edits) : undefined;
			const result = await createEntryWithOfflineFallback(data.personId, choice.metricId, day, undefined, choice.sport || undefined, posted, textOf(edits, MAX_CAPTION) || undefined);
			if (!result.success) {
				error = t.log.saveFailed;
				return;
			}
			if (!result.offline) await invalidateAll();
			done = { ...saved, id: (result.data as { id?: number } | undefined)?.id ?? null, queueId: result.queueId ?? null };
			choice = null;
			photo = null;
			edits = noEdits();
			day = maxDay;
			dayChosen = dayFromPhoto = false;
			navigator.vibrate?.(30);
			scrollTo({ top: 0, behavior: 'smooth' }); // the new mark is drawn in the header
		} catch {
			error = t.log.saveFailed;
		} finally {
			busy = false;
			viewer?.close();
		}
	}

	/** Takes the entry back and puts everything in the form again, photo included */
	async function undo() {
		if (!done || busy) return;
		busy = true;
		error = '';
		const last = done;
		try {
			if (last.queueId) await removeFromQueue(last.queueId);
			else {
				const res = await fetch(`${base}/api/entries`, {
					method: 'DELETE',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ id: last.id })
				});
				if (!res.ok) throw new Error();
				await invalidateAll();
			}
			({ choice, day, photo, edits } = last);
			makeThumbnail();
			dayChosen = true;
			done = null;
		} catch {
			error = L('Ongedaan maken is niet gelukt. Je kunt de log hieronder verwijderen.', 'Undo failed. You can delete the entry below.');
		}
		busy = false;
	}

	onMount(() => {
		// From the camera button in the feed or on the home screen icon
		if (page.url.searchParams.has('camera')) {
			void tick().then(() => {
				replaceState(`${base}/log`, {});
				buttons?.openCamera();
			});
		}
		// Phones may close the page while the camera is open: keep what was already chosen
		try {
			const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
			if (draft && Date.now() - draft.at < 15 * 60_000 && data.metrics.some((m) => m.id === draft.choice?.metricId)) {
				choice = draft.choice;
				if (draft.dayChosen) setDay(draft.day);
			}
		} catch {
			// No draft then
		}
		const wake = () => {
			const now = localDateString();
			if (document.hidden || now === today) return;
			if (day === maxDay && !photo) day = now > lastDay ? lastDay : now;
			today = now;
		};
		// A queued entry that has been sent can no longer be taken out of the queue
		const sent = () => {
			if (done?.queueId) done = null;
		};
		document.addEventListener('visibilitychange', wake);
		window.addEventListener('offline-sync-complete', sent);
		return () => {
			document.removeEventListener('visibilitychange', wake);
			window.removeEventListener('offline-sync-complete', sent);
		};
	});
	let started = false;
	$effect(() => {
		const draft = choice && { choice, day, dayChosen, at: Date.now() };
		if (!started) {
			started = true;
			if (!draft) return; // do not wipe the draft before it is restored
		}
		if (draft) sessionStorage.setItem(DRAFT, JSON.stringify(draft));
		else sessionStorage.removeItem(DRAFT);
	});
</script>

{#snippet otherSelect()}
	<select
		aria-label={L('Andere sport', 'Other sport')}
		value={otherSport && isListedSport(choice!.sport) ? choice!.sport : ''}
		onchange={(e) => {
			if (e.currentTarget.value !== '+new') return choose(data.sportingMetricId!, e.currentTarget.value);
			e.currentTarget.value = '';
			newSport.open();
		}}
	>
		<option value="" disabled>{L('Kies een sport', 'Choose a sport')}</option>
		<option value="+new">{L('+ Staat er niet bij', '+ Not in the list')}</option>
		{#each groupedSports() as group}
			<optgroup label={L(sportGroupNl(group.label), group.label)}>
				{#each group.sports as s}<option value={s.value}>{s.emoji} {sportName(s)}</option>{/each}
			</optgroup>
		{/each}
	</select>
{/snippet}

<section class="card">
	<div class="p-4 pb-5 sm:p-6">
		<h2 id="what" class="text-xl font-extrabold">{L('Wat heb je gedaan?', 'What did you do?')}</h2>
		<div role="group" aria-labelledby="what" class="mt-3 grid grid-cols-3 gap-2">
			{#if data.sportingMetricId !== null}
				{#each sports as s (s.value)}
					<button type="button" class="tile" aria-pressed={choice?.sport === s.value} onclick={() => choose(data.sportingMetricId!, s.value)}>
						<span class="emoji" aria-hidden="true">{s.emoji}</span>
						<span class="name">{shortName(s)}</span>
					</button>
				{/each}
				<!-- The phone's own list opens with one tap: the select lies invisibly on top of the tile -->
				<div class="tile other" class:on={otherSport}>
					{#if otherSport}
						<span class="emoji" aria-hidden="true">{otherSport.emoji}</span>
						<span class="name" aria-hidden="true">{choiceName}</span>
					{:else}
						<Plus size={28} aria-hidden="true" />
						<span class="name" aria-hidden="true">{L('Andere sport', 'Other sport')}</span>
					{/if}
					{@render otherSelect()}
				</div>
			{/if}
			{#each others as metric (metric.id)}
				<button
					type="button"
					class="tile wide"
					class:cake={isCake(metric.name)}
					aria-pressed={choice?.metricId === metric.id}
					onclick={() => choose(metric.id)}
				>
					<span class="emoji" aria-hidden="true">{metricEmoji(metric.name, metric.emoji)}</span>
					<span class="name">{translateMetric(metric.name, getLocale(), metric.name_nl)}</span>
				</button>
			{/each}
		</div>

		<h2 id="when" class="mt-6 font-bold">{L('Wanneer?', 'When?')}</h2>
		<div role="group" aria-labelledby="when" class="days mt-2 flex flex-wrap gap-1.5">
			{#each quickDays as d (d.date)}
				<button type="button" class="chip" aria-pressed={day === d.date} onclick={() => setDay(d.date)}>{d.label}</button>
			{/each}
			{#if maxDay > firstDay}
				<div class="chip day" class:on={otherDay}>
					<CalendarDays size={18} aria-hidden="true" />
					<span aria-hidden="true">{otherDay ? dayName : L('Andere dag', 'Other day')}</span>
					<input
						type="date"
						aria-label={L('Andere dag', 'Other day')}
						value={day}
						min={firstDay}
						max={maxDay}
						onchange={(e) => setDay(e.currentTarget.value)}
						onclick={(e) => {
							try {
								e.currentTarget.showPicker();
							} catch {
								// Older browsers open it by themselves
							}
						}}
					/>
				</div>
			{/if}
		</div>
		{#if dayFromPhoto}
			<p class="mt-2 text-gray-600" role="status">{L('Deze dag staat in je foto.', 'This day comes from your photo.')}</p>
		{/if}
	</div>

	<!-- Always the next step, always under your thumb -->
	<div class="bar">
		<div role="status" class="empty:hidden">
			{#if done}
				<div class="mb-2 flex items-center gap-2">
					<Check size={22} aria-hidden="true" class="shrink-0 text-brand-600" />
					<p class="min-w-0 flex-1 font-semibold">
						{done.queueId ? L(`${done.name} bewaard`, `${done.name} saved`) : L(`${done.name} gelogd`, `${done.name} logged`)}
					</p>
					{#if done.id || done.queueId}
						<button type="button" disabled={busy} onclick={undo} class="min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4">{L('Ongedaan maken', 'Undo')}</button>
					{/if}
				</div>
				{#if done.queueId}<p class="-mt-2 mb-2 text-gray-700">{L('Wordt verstuurd zodra je internet hebt.', 'Will be sent once you are online.')}</p>{/if}
			{:else if already > 0}
				<p class="mb-2 text-gray-700">{alreadyText}</p>
			{:else if pending > 0}
				<p class="mb-2 text-gray-700">{pending} {t.log.waiting}</p>
			{/if}
		</div>
		{#if error}<p role="alert" class="mb-2 font-medium text-danger-700">{error}</p>{/if}

		{#if needsPhoto && !photo}
			{#if !done}
				<p class="tip mb-2">
					<strong class="block">{L('Bewijsfoto', 'Photo proof')}</strong>
					<span class="text-gray-700">{proofTip}</span>
				</p>
			{/if}
			<PhotoButtons bind:this={buttons} {onphoto} {onfail} primary />
		{:else}
			<div class="flex gap-3">
				{#if photo}
					<button type="button" onclick={() => viewer?.showModal()} aria-label={L('Foto bekijken of vervangen', 'View or replace photo')} class="shrink-0 rounded-lg">
						<img src="data:image/jpeg;base64,{thumbnail}" alt="" class="h-14 w-14 rounded-lg object-cover" />
					</button>
				{/if}
				<button type="button" onclick={save} disabled={!choice || busy} class="btn btn-solid h-14 min-w-0 flex-1 text-lg">
					{#if busy}
						{L('Opslaan…', 'Saving…')}
					{:else if choice}
						<span class="truncate">{L(`${choiceName} loggen`, `Log ${choiceName.toLowerCase()}`)}{day === today ? '' : `, ${dayName.toLowerCase()}`}</span>
					{:else}
						{L('Tik aan wat je deed', 'Tap what you did')}
					{/if}
				</button>
			</div>
		{/if}
	</div>
</section>

<dialog bind:this={viewer} onclose={makeThumbnail} aria-labelledby="proof-title" class="proof">
	<div class="flex items-center gap-2 py-1 pl-4 pr-1">
		<h2 id="proof-title" class="min-w-0 flex-1 truncate text-lg font-extrabold">{choice ? `${choiceName}, ${dayName.toLowerCase()}` : L('Je bewijsfoto', 'Your photo proof')}</h2>
		<button type="button" onclick={() => viewer?.close()} aria-label={L('Sluiten', 'Close')} class="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/15"><X size={24} aria-hidden="true" /></button>
	</div>
	<div class="stage">
		{#if photo}
			{#key photo}<PhotoEditor {photo} bind:this={editor} bind:edits labels={[...(choice ? [`${choiceEmoji} ${choiceName}`] : []), ...(takenAt ? [`🕒 ${takenAt}`] : []), `📅 ${dayName}`]} />{/key}
		{/if}
	</div>
	<div class="foot">
		{#if chooseHere}
			<div class="picks scrollbar-hide" role="group" aria-label={L('Wat heb je gedaan?', 'What did you do?')}>
				{#each sports as s (s.value)}
					<button type="button" aria-pressed={choice?.sport === s.value} onclick={() => choose(data.sportingMetricId!, s.value)}>{s.emoji} {shortName(s)}</button>
				{/each}
				{#each others as metric (metric.id)}
					<button type="button" aria-pressed={choice?.metricId === metric.id} onclick={() => choose(metric.id)}>{metricEmoji(metric.name, metric.emoji)} {isCake(metric.name) ? L('Taart', 'Cake') : translateMetric(metric.name, getLocale(), metric.name_nl)}</button>
				{/each}
				{#if data.sportingMetricId !== null}
					<div class="pick-other" class:on={otherSport}>
						<span aria-hidden="true">{otherSport ? `${otherSport.emoji} ${choiceName}` : L('Andere sport', 'Other sport')}</span>
						{@render otherSelect()}
					</div>
				{/if}
			</div>
		{/if}
		{#if dark}
			<p role="status" class="font-semibold text-gold">{L('De foto is erg donker. Maak liever een nieuwe.', 'This photo is very dark. Better take a new one.')}</p>
		{:else}
			{#if already > 0}<p class="font-semibold">{alreadyText}</p>{/if}
			<p>{L(`Iedereen ziet deze foto ${FEED_DAYS} dagen in de feed.`, `Everybody sees this photo in the feed for ${FEED_DAYS} days.`)}{#if dayFromPhoto}{' '}{L('De dag komt uit de foto.', 'The day comes from the photo.')}{/if}</p>
		{/if}
		<div class="mt-2 flex gap-2">
			<PhotoButtons {onphoto} {onfail} again />
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" autofocus disabled={busy || !choice} onclick={save} class="btn btn-solid h-14 min-w-0 flex-1 text-lg">
				<span class="truncate">{busy ? L('Opslaan…', 'Saving…') : choice ? L(`${choiceName} loggen`, `Log ${choiceName.toLowerCase()}`) : L('Tik aan wat je deed', 'Tap what you did')}</span>
			</button>
		</div>
	</div>
</dialog>

<NewSport bind:this={newSport} onchoose={(sport) => choose(data.sportingMetricId!, sport)} />

<style>
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		min-width: 0;
		min-height: 5.5rem;
		padding: 0.5rem 0.25rem;
		border: 2px solid var(--color-gray-200);
		border-radius: 0.75rem;
		font-weight: 600;
		font-size: 0.9375rem;
		line-height: 1.15;
		text-align: center;
		touch-action: manipulation;
	}
	@media (hover: hover) {
		.tile:hover {
			border-color: var(--color-brand-400);
		}
	}
	.tile:active {
		background: var(--color-gray-100);
	}
	.tile .emoji {
		font-size: 1.85rem;
		line-height: 1;
	}
	.tile .name {
		max-width: 100%;
		overflow-wrap: break-word;
		hyphens: auto;
	}
	.tile.wide {
		grid-column: 1 / -1;
		flex-direction: row;
		gap: 0.6rem;
		min-height: 4rem;
	}
	.tile.cake {
		border-color: var(--color-berry-200);
	}
	.tile[aria-pressed='true'],
	.tile.on,
	.chip.on {
		background: var(--color-solid);
		border-color: var(--color-solid);
		color: #fff;
	}
	.tile.cake[aria-pressed='true'] {
		background: var(--color-cake);
		border-color: var(--color-cake);
	}
	.chip.day {
		position: relative;
	}
	/* Three days next to each other, also on a narrow phone */
	.days .chip {
		padding-inline: 0.7rem;
		white-space: nowrap;
	}
	@media (max-width: 359px) {
		.tile {
			font-size: 0.8125rem;
		}
	}
	.tile select,
	.pick-other select,
	.day input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		min-height: 0;
		opacity: 0;
		font-size: 1rem;
		cursor: pointer;
	}
	.other:focus-within,
	.day:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	.proof {
		width: min(34rem, 100%);
		max-width: none;
		height: min(52rem, 100dvh);
		max-height: 100dvh;
		margin: auto;
		padding-top: env(safe-area-inset-top);
		background: #0c1712;
		color: #fff;
	}
	.proof[open] {
		display: flex;
		flex-direction: column;
	}
	.proof::backdrop {
		background: rgb(5 20 14 / 0.75);
	}
	/* The whole photo, as large as the screen allows */
	.stage {
		position: relative;
		display: grid;
		flex: 1;
		min-height: 0;
	}
	.picks {
		display: flex;
		gap: 0.4rem;
		margin: 0 -0.75rem 0.5rem;
		padding: 0.25rem 0.75rem;
		overflow-x: auto;
	}
	.picks > * {
		position: relative;
		display: flex;
		flex: none;
		align-items: center;
		min-height: 2.75rem;
		padding-inline: 0.85rem;
		border: 2px solid rgb(255 255 255 / 0.4);
		border-radius: 1.5rem;
		font-weight: 600;
		white-space: nowrap;
	}
	.picks [aria-pressed='true'],
	.picks .on {
		border-color: #fff;
		background: #fff;
		color: #101a15;
	}
	.pick-other:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	.foot {
		padding: 0.6rem 0.75rem max(0.75rem, env(safe-area-inset-bottom));
	}
	@media (max-width: 639px) {
		.proof {
			height: 100dvh;
		}
	}
	@media (min-width: 640px) {
		.proof {
			border-radius: 0.75rem;
		}
	}
	@media (max-height: 619px) {
		.tip {
			display: none;
		}
	}
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 10;
		padding: 0.75rem 1rem max(0.75rem, env(safe-area-inset-bottom));
		border-top: 1px solid var(--color-gray-200);
		border-radius: 0 0 0.75rem 0.75rem;
		background: var(--color-surface);
	}
</style>
