<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import { formatDay } from '#lib/dates.ts';
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { onMount, tick, untrack } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { translateMetric } from '#lib/i18n.ts';
	import { isCake, metricEmoji } from '#lib/metrics.ts';
	import { localDateString, photoRequired } from '#lib/seasonRules.ts';
	import { canonicalSportTag, findSport, groupedSports, isListedSport, sportGroupNl, SPORTS, type SportEntry } from '#lib/sports.ts';
	import { cakeIcon, sportIcon } from '#lib/sportIcons.ts';
	import { sportInText } from '#lib/sportText.ts';
	import { getDateLocale, getLocale, getT, L } from '#lib/stores/locale.svelte.ts';
	import { createEntryWithOfflineFallback, getPendingEntriesCount, removeFromQueue } from '#lib/stores/offlineQueue.svelte.ts';
	import { MAX_CAPTION, MAX_PHOTOS } from '#lib/feed.ts';
	import { photoIsDark } from '#lib/photo.ts';
	import { noEdits, renderPhoto, textOf } from '#lib/photoEdit.ts';
	import { findAchievement } from '#lib/achievements.ts';
	import { achievementName } from '#lib/achievementText.ts';
	import NewSport from '#lib/components/NewSport.svelte';
	import PhotoEditor from '#lib/components/PhotoEditor.svelte';
	import PhotoButtons from '#lib/components/PhotoButtons.svelte';
	import Camera from '@lucide/svelte/icons/camera';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Check from '@lucide/svelte/icons/check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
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
		choice?.sport && !data.sportTiles.includes(choice.sport) ? choice.sport : null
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

	/** The choice comes from a sticker or text on the photo, so another one may change it */
	let fromPhoto = $state(false);

	function choose(metricId: number, sport = '') {
		choice = { metricId, sport };
		fromPhoto = false;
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
			formatDay(new Date(`${day}T00:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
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
	type Shot = {
		id: number;
		/** As taken; what was put on it stays apart until it is posted */
		photo: string;
		edits: ReturnType<typeof noEdits>;
		thumbnail: string;
		dark: boolean;
		takenAt: string;
	};
	let shots = $state<Shot[]>([]);
	/** The one that is shown large */
	let at = $state(0);
	const shot = $derived<Shot | undefined>(shots[at]);
	let nextShot = 0;
	let editor: PhotoEditor | undefined = $state();
	let viewer: HTMLDialogElement | undefined = $state();

	/** The photo came first: choose what it shows right under it */
	let chooseHere = $state(false);
	let buttons: PhotoButtons | undefined = $state();
	let adder: PhotoButtons | undefined = $state();

	function makeShot(photo: string, live: boolean): Shot {
		const id = nextShot++;
		void photoIsDark(photo).then((dark) => {
			const made = shots.find((s) => s.id === id);
			if (made) made.dark = dark;
		});
		return { id, photo, edits: noEdits(), thumbnail: photo, dark: false, takenAt: live ? new Date().toLocaleTimeString(getDateLocale(), { hour: '2-digit', minute: '2-digit' }) : '' };
	}

	/** Show it large right away: this is what everybody will see */
	function shown(takenOn: string | null) {
		error = '';
		done = null;
		if (!viewer?.open) {
			chooseHere = !choice;
			viewer?.showModal();
		}
		// The first photo decides the day
		if (at === 0 && takenOn && !dayChosen && takenOn !== day && inSeason(takenOn)) {
			day = takenOn;
			dayFromPhoto = true;
		}
	}
	function addPhoto(photo: string, takenOn: string | null, live = false) {
		if (shots.length >= MAX_PHOTOS) return;
		leaveShot();
		shots.push(makeShot(photo, live));
		at = shots.length - 1;
		shown(takenOn);
	}
	function replacePhoto(photo: string, takenOn: string | null, live = false) {
		shots[at] = makeShot(photo, live);
		shown(takenOn);
	}
	function removeShot(index: number) {
		shots.splice(index, 1);
		if (index <= at) at = Math.max(0, at - 1);
		if (shots.length > 0) return;
		viewer?.close();
		if (dayFromPhoto) day = maxDay;
		dayFromPhoto = false;
	}
	function showShot(index: number) {
		leaveShot();
		at = index;
	}
	function openShot(index: number) {
		showShot(index);
		viewer?.showModal();
	}
	/** Finishes what is being typed or drawn and updates the small version */
	function leaveShot() {
		editor?.finish();
		const left = shots[at];
		if (left) void renderPhoto(left.photo, left.edits).then((made) => (left.thumbnail = made)).catch(() => {});
	}
	const cake = $derived(others.find((m) => isCake(m.name)));
	/** Our own pictures to stick on the photo: what was chosen and your usual sports first */
	const stickers = $derived.by(() => {
		const first = [choice?.sport, ...data.sportTiles].flatMap((value) => (value && findSport(value)?.value) || []);
		const list = [...new Set([...first, ...SPORTS.map((s) => s.value)])].flatMap((value) => {
			const icon = sportIcon(value);
			return 'src' in icon ? [{ tag: value, name: shortName(findSport(value)!), src: icon.src }] : [];
		});
		// On the first row, as it is logged often too
		if (cake) list.splice(3, 0, { tag: 'cake', name: L('Taart', 'Cake'), src: cakeIcon });
		return list;
	});
	// A padel sticker or "Lekker gepadeld" on the photo: then it was padel. What was tapped always wins.
	const hint = $derived.by<Choice | null>(() => {
		const tag = shots.flatMap((s) => s.edits.items).find((i) => i.sticker)?.sticker?.tag;
		if (tag === 'cake') return cake ? { metricId: cake.id, sport: '' } : null;
		const sport = tag ?? sportInText(shots.map((s) => textOf(s.edits, MAX_CAPTION)).join(' '));
		return sport && data.sportingMetricId !== null ? { metricId: data.sportingMetricId, sport } : null;
	});
	const hintKey = $derived(hint && `${hint.metricId} ${hint.sport}`);
	$effect(() => {
		void hintKey; // only when it changes, not on every move of a sticker
		untrack(() => {
			if (choice && !fromPhoto) return;
			if (hint) choice = hint;
			else if (fromPhoto) choice = null;
			fromPhoto = !!hint;
		});
	});
	const photoTip = $derived.by(() => {
		const metric = data.metrics.find((m) => m.id === choice?.metricId);
		if (metric && isCake(metric.name)) return L('Zet je taart erop.', 'Get your cake in it.');
		return L('Laat zien wat je doet of waar je bent.', 'Show what you do or where you are.');
	});
	const onfail = () => {
		viewer?.close();
		error = t.log.photoFailed;
	};

	// --- Save and undo ---
	type Done = { choice: Choice; day: string; shots: Shot[]; name: string; id: number | null; queueId: string | null; earned: string[] };
	let done = $state.raw<Done | null>(null);
	let busy = $state(false);
	let error = $state('');

	async function save() {
		if (!choice || busy || (needsPhoto && shots.length === 0)) return;
		busy = true;
		error = '';
		editor?.finish();
		const saved = { choice, day, shots: $state.snapshot(shots), name: choiceName };
		try {
			const posted: string[] = [];
			for (const s of saved.shots) posted.push(await renderPhoto(s.photo, s.edits));
			const caption = saved.shots.map((s) => textOf(s.edits, MAX_CAPTION)).find(Boolean);
			const result = await createEntryWithOfflineFallback(data.personId, choice.metricId, day, undefined, choice.sport || undefined, posted.length > 0 ? posted : undefined, caption);
			if (!result.success) {
				error = t.log.saveFailed;
				return;
			}
			if (!result.offline) await refreshAll();
			const made = result.data as { id?: number; newAchievements?: string[] } | undefined;
			done = { ...saved, id: made?.id ?? null, queueId: result.queueId ?? null, earned: made?.newAchievements ?? [] };
			choice = null;
			fromPhoto = false;
			shots = [];
			at = 0;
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
				const res = await callApi('entries', 'DELETE', { id: last.id });
				if (!res.ok) throw new Error();
				await refreshAll();
			}
			({ choice, day } = last);
			fromPhoto = false;
			shots = last.shots;
			at = 0;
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
				void goto(resolve('log'), { shallow: true, replace: true });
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
			if (day === maxDay && shots.length === 0) day = now > lastDay ? lastDay : now;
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
				{#each group.sports as s}<option value={s.value}>{sportName(s)}</option>{/each}
			</optgroup>
		{/each}
	</select>
{/snippet}

<section class="card">
	<div class="p-4 pb-5 sm:p-6">
		{#if needsPhoto || shot}
			<h2 id="photo" class="text-xl font-extrabold">{shots.length > 1 ? L('Je foto’s', 'Your photos') : shot ? L('Je foto', 'Your photo') : L('Begin met een foto', 'Start with a photo')}</h2>
			<div role="group" aria-labelledby="photo" class="photos mb-6 mt-3">
				{#each shots as s, i (s.id)}
					<div class="taken">
						<button type="button" onclick={() => openShot(i)} aria-label={shots.length > 1 ? L(`Foto ${i + 1} van ${shots.length} bekijken`, `View photo ${i + 1} of ${shots.length}`) : L('Foto bekijken of toevoegen', 'View or add photos')}>
							<img src="data:image/jpeg;base64,{s.thumbnail}" alt="" />
						</button>
						<button type="button" class="off" disabled={busy} onclick={() => removeShot(i)} aria-label={L(`Foto ${i + 1} weghalen`, `Remove photo ${i + 1}`)}><span><X size={18} aria-hidden="true" /></span></button>
					</div>
				{:else}
					<button type="button" class="frame" onclick={() => buttons?.openCamera()}>
						<Camera size={40} aria-hidden="true" class="shrink-0 text-brand-600" />
						<span>{photoTip}</span>
					</button>
				{/each}
			</div>
		{/if}

		<h2 id="what" class="text-xl font-extrabold">{L('Wat heb je gedaan?', 'What did you do?')}</h2>
		<div role="group" aria-labelledby="what" class="mt-3 grid grid-cols-3 gap-2">
			{#if data.sportingMetricId !== null}
				{#each sports as s (s.value)}
					<button type="button" class="tile" aria-pressed={choice?.sport === s.value} onclick={() => choose(data.sportingMetricId!, s.value)}>
						<ActivityIcon sport={s.value} size="3.75rem" />
						<span class="name">{shortName(s)}</span>
					</button>
				{/each}
				<!-- The phone's own list opens with one tap: the select lies invisibly on top of the tile -->
				<div class={['tile other', { on: otherSport }]}>
					{#if otherSport}
						<ActivityIcon sport={otherSport} size="3.75rem" />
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
					class={['tile wide', { cake: isCake(metric.name) }]}
					aria-pressed={choice?.metricId === metric.id}
					onclick={() => choose(metric.id)}
				>
					<ActivityIcon {metric} size="3.75rem" />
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
				<div class={['chip day', { on: otherDay }]}>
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
				{#if done.earned.length > 0}
					<a href={resolve('achievements')} class="earned">
						<span class="block text-sm">{done.earned.length > 1 ? L('Nieuwe prestaties', 'New achievements') : L('Nieuwe prestatie', 'New achievement')}</span>
						{#each done.earned as key (key)}<strong class="block"><span aria-hidden="true">{findAchievement(key)?.emoji}</span> {achievementName(key)}</strong>{/each}
					</a>
				{/if}
				{#if done.queueId}<p class="-mt-2 mb-2 text-gray-700">{L('Wordt verstuurd zodra je internet hebt.', 'Will be sent once you are online.')}</p>{/if}
			{:else if already > 0}
				<p class="mb-2 text-gray-700">{alreadyText}</p>
			{:else if pending > 0}
				<p class="mb-2 text-gray-700">{pending} {t.log.waiting}</p>
			{/if}
		</div>
		{#if error}<p role="alert" class="mb-2 font-medium text-danger-700">{error}</p>{/if}

		{#if needsPhoto && !shot}
			<PhotoButtons bind:this={buttons} onphoto={addPhoto} {onfail} primary max={MAX_PHOTOS} />
		{:else}
			<button type="button" onclick={save} disabled={!choice || busy} class="btn btn-solid h-14 w-full text-lg">
				{#if busy}
					{L('Opslaan…', 'Saving…')}
				{:else if choice}
					<span class="truncate">{L(`${choiceName} loggen`, `Log ${choiceName.toLowerCase()}`)}{day === today ? '' : `, ${dayName.toLowerCase()}`}</span>
				{:else}
					{L('Tik aan wat je deed', 'Tap what you did')}
				{/if}
			</button>
		{/if}
	</div>
</section>

<dialog bind:this={viewer} onclose={leaveShot} aria-labelledby="photo-title" class="viewer">
	<div class="flex items-center gap-2 py-1 pl-4 pr-1">
		<h2 id="photo-title" class="min-w-0 flex-1 truncate text-lg font-extrabold">{choice ? `${choiceName}, ${dayName.toLowerCase()}` : L('Je foto', 'Your photo')}</h2>
		<button type="button" onclick={() => viewer?.close()} aria-label={L('Sluiten', 'Close')} class="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/15"><X size={24} aria-hidden="true" /></button>
	</div>
	<div class="stage">
		{#if shot}
			<!-- The fallback is only used while the editor of a removed photo closes -->
			{#key shot.id}<PhotoEditor photo={shot.photo} bind:this={editor} bind:edits={() => shots[at]?.edits ?? noEdits(), (edits) => shots[at] && (shots[at].edits = edits)} labels={[...(choice ? [`${choiceEmoji} ${choiceName}`] : []), ...(shot.takenAt ? [`🕒 ${shot.takenAt}`] : []), `📅 ${dayName}`]} {stickers} />{/key}
		{/if}
	</div>
	<div class="foot">
		<div class="shots" role="group" aria-label={L('Foto’s', 'Photos')}>
			{#if shots.length > 1}
				{#each shots as s, i (s.id)}
					<button type="button" aria-pressed={i === at} aria-label={L(`Foto ${i + 1} van ${shots.length}`, `Photo ${i + 1} of ${shots.length}`)} onclick={() => showShot(i)}><img src="data:image/jpeg;base64,{s.thumbnail}" alt="" /></button>
				{/each}
			{/if}
			{#if shots.length < MAX_PHOTOS}
				<button type="button" class="more" aria-label={L('Nog een foto', 'Another photo')} onclick={() => adder?.openCamera()}><Plus size={22} aria-hidden="true" />{#if shots.length < 2}{L('Nog een foto', 'Another photo')}{/if}</button>
			{/if}
			<button type="button" class="more ml-auto" disabled={busy} aria-label={L('Deze foto weghalen', 'Remove this photo')} onclick={() => removeShot(at)}><Trash2 size={20} aria-hidden="true" /></button>
		</div>
		{#if chooseHere}
			<div class="picks scrollbar-hide" role="group" aria-label={L('Wat heb je gedaan?', 'What did you do?')}>
				{#each sports as s (s.value)}
					<button type="button" aria-pressed={choice?.sport === s.value} onclick={() => choose(data.sportingMetricId!, s.value)}><ActivityIcon sport={s.value} size="2.4rem" /> {shortName(s)}</button>
				{/each}
				{#each others as metric (metric.id)}
					<button type="button" aria-pressed={choice?.metricId === metric.id} onclick={() => choose(metric.id)}><ActivityIcon {metric} size="2.4rem" /> {isCake(metric.name) ? L('Taart', 'Cake') : translateMetric(metric.name, getLocale(), metric.name_nl)}</button>
				{/each}
				{#if data.sportingMetricId !== null}
					<div class={['pick-other', { on: otherSport }]}>
						{#if otherSport}<ActivityIcon sport={otherSport} size="2.4rem" />{/if}
						<span aria-hidden="true">{otherSport ? choiceName : L('Andere sport', 'Other sport')}</span>
						{@render otherSelect()}
					</div>
				{/if}
			</div>
		{/if}
		{#if shot?.dark}
			<p role="status" class="font-semibold text-gold">{L('De foto is erg donker. Maak liever een nieuwe.', 'This photo is very dark. Better take a new one.')}</p>
		{:else}
			{#if fromPhoto}<p role="status" class="font-semibold">{L(`${choiceName}, want dat staat op je foto.`, `${choiceName}, because your photo says so.`)}</p>{/if}
			{#if already > 0}<p class="font-semibold">{alreadyText}</p>{/if}
			<p>{shots.length > 1 ? L('Iedereen ziet deze foto’s in de feed en het album.', 'Everybody sees these photos in the feed and the album.') : L('Iedereen ziet deze foto in de feed en het album.', 'Everybody sees this photo in the feed and the album.')}{#if dayFromPhoto}{' '}{L('De dag komt uit de foto.', 'The day comes from the photo.')}{/if}</p>
		{/if}
		<div class="mt-2 flex gap-2">
			<PhotoButtons onphoto={replacePhoto} {onfail} again />
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" autofocus disabled={busy || !choice} onclick={save} class="btn btn-solid h-14 min-w-0 flex-1 text-lg">
				<span class="truncate">{busy ? L('Opslaan…', 'Saving…') : choice ? L(`${choiceName} loggen`, `Log ${choiceName.toLowerCase()}`) : L('Tik aan wat je deed', 'Tap what you did')}</span>
			</button>
		</div>
	</div>
	<PhotoButtons bind:this={adder} onphoto={addPhoto} {onfail} hidden max={MAX_PHOTOS - shots.length} />
</dialog>

<NewSport bind:this={newSport} onchoose={(sport) => choose(data.sportingMetricId!, sport)} />

<style>
	.photos {
		display: flex;
		gap: 0.4rem;
		height: 9rem;
	}
	.photos > * {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		border-radius: 0.75rem;
		touch-action: manipulation;
	}
	.taken {
		position: relative;
	}
	.taken button:first-child {
		width: 100%;
		height: 100%;
	}
	.off {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
	}
	.off span {
		padding: 0.3rem;
		border-radius: 50%;
		background: rgb(5 20 14 / 0.75);
		color: #fff;
	}
	.taken img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.frame {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.75rem;
		border: 2px dashed var(--color-brand-400);
		background: var(--color-brand-50);
		font-weight: 600;
		text-align: center;
	}
	/* Leaves room for the sports on a small phone */
	@media (max-height: 619px) {
		.photos {
			height: 6rem;
		}
	}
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
	.viewer {
		width: min(34rem, 100%);
		max-width: none;
		height: min(52rem, 100dvh);
		max-height: 100dvh;
		margin: auto;
		padding-top: env(safe-area-inset-top);
		background: #0c1712;
		color: #fff;
	}
	.viewer[open] {
		display: flex;
		flex-direction: column;
	}
	.viewer::backdrop {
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
		gap: 0.4rem;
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
	.shots {
		display: flex;
		gap: 0.4rem;
		margin-bottom: 0.5rem;
	}
	.shots button {
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		overflow: hidden;
		border: 2px solid transparent;
		border-radius: 0.5rem;
	}
	.shots [aria-pressed='true'] {
		border-color: #fff;
	}
	.shots img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.shots .more {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		width: auto;
		min-width: 2.75rem;
		padding-inline: 0.6rem;
		border-color: rgb(255 255 255 / 0.4);
		font-weight: 600;
	}
	.pick-other:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	.foot {
		padding: 0.6rem 0.75rem max(0.75rem, env(safe-area-inset-bottom));
	}
	@media (max-width: 639px) {
		.viewer {
			height: 100dvh;
		}
	}
	@media (min-width: 640px) {
		.viewer {
			border-radius: 0.75rem;
		}
	}
	.earned {
		display: block;
		margin-bottom: 0.75rem;
		padding: 0.6rem 0.85rem;
		border-radius: 0.5rem;
		background: var(--color-gold);
		color: var(--color-gold-ink);
		animation: pop 0.35s ease-out;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.earned {
			animation: none;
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
