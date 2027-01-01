<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { translateMetric } from '$lib/i18n';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { metricEmoji } from '$lib/metrics';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import X from '@lucide/svelte/icons/x';
	import Check from '@lucide/svelte/icons/check';
	import Download from '@lucide/svelte/icons/download';

	let { data }: { data: PageData } = $props();

	type Entry = PageData['entries'][number];
	const PAGE = 30;

	let personId = $state<number | null>(null);
	let shown = $state(PAGE);
	let broken = $state<Record<string, boolean>>({});
	let viewer: HTMLDialogElement | undefined = $state();
	/** What the viewer walks through. Fixed while it is open, so a verdict does not shift the photos */
	let queue = $state<number[]>([]);
	let position = $state(0);
	let reviewing = $state(false);
	let asking = $state(false);
	let reason = $state('');
	let busy = $state(false);
	let error = $state('');
	let reasonField: HTMLInputElement | undefined = $state();

	const person = (id: number) => data.people.find((p) => p.id === id)!;
	const matching = $derived(data.entries.filter((e) => personId === null || e.personId === personId));
	const photos = $derived(matching.filter((e) => e.photo));
	const waiting = $derived(matching.filter((e) => e.waiting));
	// Oldest first: that is the order in which they came in
	const toReview = $derived(photos.filter((e) => !e.status).sort((a, b) => a.id - b.id));
	const countFor = (id: number) => data.entries.filter((e) => e.photo && e.personId === id).length;
	const total = $derived(data.entries.filter((e) => e.photo).length);
	const current = $derived(data.entries.find((e) => e.id === queue[position] && e.photo) ?? null);

	// Newest day first, as the entries already come
	const days = $derived.by(() => {
		const result: { date: string; items: Entry[] }[] = [];
		photos.slice(0, shown).forEach((entry) => {
			if (result.at(-1)?.date !== entry.date) result.push({ date: entry.date, items: [] });
			result.at(-1)!.items.push(entry);
		});
		return result;
	});

	function choose(id: number | null) {
		personId = id;
		shown = PAGE;
	}
	function show(entries: Entry[], start: number, review = false) {
		queue = entries.map((e) => e.id);
		reviewing = review;
		go(start);
		viewer?.showModal();
	}
	function go(to: number) {
		if (to < 0 || to >= queue.length) return;
		position = to;
		asking = false;
		reason = '';
		error = '';
	}
	async function judge(entry: Entry, status: 'ok' | 'rejected') {
		if (busy) return;
		busy = true;
		error = '';
		const res = await fetch(`${base}/api/proof`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ids: [entry.id], status, note: status === 'rejected' ? reason : undefined })
		}).catch(() => null);
		if (res?.ok) {
			await invalidateAll();
			asking = false;
			reason = '';
			if (reviewing) {
				if (position < queue.length - 1) go(position + 1);
				else viewer?.close();
			}
		} else error = L('Niet opgeslagen. Controleer je internet en probeer het opnieuw.', 'Not saved. Check your internet and try again.');
		busy = false;
	}
	async function ask() {
		asking = true;
		await tick();
		reasonField?.focus();
	}

	// Swipe through the photos on a phone
	let touchX: number | null = null;
	function swiped(event: TouchEvent) {
		if (touchX === null) return;
		const moved = event.changedTouches[0].clientX - touchX;
		touchX = null;
		if (Math.abs(moved) > 50) go(position + (moved < 0 ? 1 : -1));
	}
	function label(entry: Entry): string {
		const sport = entry.metric.toLowerCase() === 'sporting' && entry.tags ? findSport(canonicalSportTag(entry.tags)) : undefined;
		if (sport) return `${sport.emoji} ${getT().sports[sport.translationKey] ?? sport.englishLabel}`;
		return `${metricEmoji(entry.metric)} ${translateMetric(entry.metric, getLocale())}`;
	}
	const day = (date: string) =>
		new Date(`${date}T12:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
	const photoUrl = (entry: Entry) => `${base}/api/entries/${entry.id}/photo?v=${entry.photo}`;
</script>

{#snippet picture(entry: Entry, classes: string)}
	{#if broken[`${entry.id}-${entry.photo}`]}
		<span class="{classes} grid place-items-center bg-gray-200 text-gray-700 text-sm text-center p-2">{L('Foto niet gevonden', 'Photo not found')}</span>
	{:else}
		<img src={photoUrl(entry)} alt={L(`Bewijs van ${person(entry.personId).name}, ${day(entry.date)}`, `Proof from ${person(entry.personId).name}, ${day(entry.date)}`)} loading="lazy" onerror={() => (broken[`${entry.id}-${entry.photo}`] = true)} class={classes} />
	{/if}
{/snippet}

<PageHeader title={L('Bewijs', 'Proof')} subtitle={L('Kloppen de foto’s van iedereen? De groep ziet ze alleen de eerste dagen, in de feed.', 'Do everyone’s photos add up? The group only sees them the first days, in the feed.')}>
	{#snippet actions()}
		<a href="{base}/feed" class="on-field">Feed</a>
		{#if total > 0}
			<a href="{base}/api/proof/download" download class="on-field"><Download size={18} aria-hidden="true" /> {L('Download', 'Download')}</a>
		{/if}
	{/snippet}
	{#if total > 0}
		<p class="mt-5 flex items-baseline gap-x-3">
			<span class="score text-6xl">{total}</span>
			<span class="text-lg">{total === 1 ? L('foto', 'photo') : L('foto’s', 'photos')} {L('in', 'in')} {data.season?.year}</span>
		</p>
	{/if}
</PageHeader>

{#if total === 0 && waiting.length === 0}
	<div class="card p-6">
		{#if data.season && !data.photoRequired}
			<h2 class="text-lg font-bold">{L(`Geen foto’s in ${data.season.year}`, `No photos in ${data.season.year}`)}</h2>
			<p class="mt-1 text-gray-700">{L('Fotobewijs is verplicht vanaf 2027.', 'Photo proof is required from 2027.')}</p>
		{:else}
			<h2 class="text-lg font-bold">{L('Nog geen foto’s', 'No photos yet')}</h2>
			<p class="mt-1 text-gray-700">{L('Zodra iemand iets logt, staat de foto hier.', 'As soon as someone logs something, the photo appears here.')}</p>
		{/if}
	</div>
{:else}
	<div class="space-y-6">
		<div class="flex flex-wrap gap-2" role="group" aria-label={L('Van wie?', 'Whose?')}>
			<button type="button" class="chip" aria-pressed={personId === null} onclick={() => choose(null)}>{L('Iedereen', 'Everyone')} <strong>{total}</strong></button>
			{#each data.people as p (p.id)}
				<button type="button" class="chip" aria-pressed={personId === p.id} onclick={() => choose(p.id)}>
					<Avatar name={p.name} emoji={p.emoji} /> {p.name} <strong>{countFor(p.id)}</strong>
				</button>
			{/each}
		</div>

		{#if toReview.length > 0}
			<section class="card p-4 sm:p-5 flex flex-wrap items-center gap-x-4 gap-y-3">
				<div class="flex-1 min-w-48">
					<h2 class="text-lg font-bold">{toReview.length === 1 ? L('1 nieuwe foto', '1 new photo') : L(`${toReview.length} nieuwe foto’s`, `${toReview.length} new photos`)}</h2>
					<p class="text-gray-700">{L('Kijk of ze kloppen. Zo niet, vraag dan een nieuwe foto.', 'See if they add up. If not, ask for a new photo.')}</p>
				</div>
				<button type="button" class="btn btn-solid max-sm:w-full" onclick={() => show(toReview, 0, true)}>{L('Bekijken', 'Review')}</button>
			</section>
		{/if}

		{#if waiting.length > 0}
			<section class="rounded-lg bg-danger-50 text-danger-800 px-4 py-3">
				<h2 class="font-bold">{L('Wacht op een foto', 'Waiting for a photo')} ({waiting.length})</h2>
				<p class="text-sm">{L('Zij zien dit bovenaan hun eigen pagina. De log telt gewoon mee; klopt hij niet, verwijder hem dan.', 'They see this at the top of their own page. The entry still counts; if it is wrong, delete it.')}</p>
				<ul class="mt-2 divide-y divide-danger-200">
					{#each waiting.slice(0, 20) as entry (entry.id)}
						<li class="py-2">
							<a href="{base}/person/{entry.personId}" class="font-semibold underline underline-offset-4">{person(entry.personId).name}</a>, {label(entry)}, {day(entry.date)}
							<span class="block text-sm">{entry.photo ? L('Nieuwe foto gevraagd', 'New photo requested') : L('Geen foto', 'No photo')}{entry.reason ? `: ${entry.reason}` : ''}</span>
						</li>
					{/each}
				</ul>
				{#if waiting.length > 20}<p class="text-sm">{L(`En nog ${waiting.length - 20}.`, `And ${waiting.length - 20} more.`)}</p>{/if}
			</section>
		{/if}

		{#if photos.length === 0 && personId !== null}
			<p class="card p-6 text-gray-700">{L(`${person(personId).name} heeft nog geen foto ingestuurd.`, `${person(personId).name} has not sent a photo yet.`)}</p>
		{/if}

		{#each days as group (group.date)}
			<section>
				<h2 class="font-bold mb-2">{day(group.date)}</h2>
				<ul class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
					{#each group.items as entry (entry.id)}
						<li>
							<button type="button" onclick={() => show(photos, photos.indexOf(entry))} class="card w-full overflow-hidden text-left">
								{@render picture(entry, 'block w-full aspect-square object-cover')}
								<span class="block px-3 py-2">
									<span class="block font-bold truncate"><Avatar name={person(entry.personId).name} emoji={person(entry.personId).emoji} /> {person(entry.personId).name}</span>
									<span class="block text-sm text-gray-600 truncate">{label(entry)}</span>
									<span class="block text-sm font-semibold {entry.status === 'rejected' ? 'text-danger-700' : entry.status ? 'text-gray-600' : 'text-brand-700'}">
										{#if entry.status === 'ok'}<Check size={15} class="inline -mt-0.5" aria-hidden="true" /> {L('Klopt', 'Approved')}{:else if entry.status}{L('Nieuwe gevraagd', 'New one asked')}{:else}{L('Nog te bekijken', 'To review')}{/if}
									</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}

		{#if photos.length > shown}
			<button type="button" class="btn btn-quiet w-full" onclick={() => (shown += PAGE)}>{L('Meer laten zien', 'Show more')} ({photos.length - shown})</button>
		{/if}
	</div>
{/if}

<dialog
	bind:this={viewer}
	aria-label={L('Foto bekijken', 'View photo')}
	onclose={() => (queue = [])}
	onclick={(e) => e.target === viewer && viewer?.close()}
	onkeydown={(e) => {
		if (e.target instanceof HTMLInputElement) return;
		if (e.key === 'ArrowLeft') go(position - 1);
		if (e.key === 'ArrowRight') go(position + 1);
	}}
	class="viewer bg-surface text-gray-900 rounded-lg overflow-hidden"
>
	{#if current}
		{@const entry = current}
		<div class="flex items-center gap-2 pl-4 pr-2 py-2">
			<div class="flex-1 min-w-0">
				<p class="font-bold truncate"><a href="{base}/person/{entry.personId}" class="underline underline-offset-4"><Avatar name={person(entry.personId).name} emoji={person(entry.personId).emoji} /> {person(entry.personId).name}</a></p>
				<p class="text-sm text-gray-600">{label(entry)}, {day(entry.date)}</p>
			</div>
			<button type="button" class="grid place-items-center w-11 h-11 rounded-lg hover:bg-gray-100" onclick={() => viewer?.close()} aria-label={L('Sluiten', 'Close')}><X size={22} aria-hidden="true" /></button>
		</div>
		<div role="presentation" ontouchstart={(e) => (touchX = e.touches.length === 1 ? e.touches[0].clientX : null)} ontouchend={swiped}>
			{#key entry.id}{@render picture(entry, 'photo block w-full object-contain bg-gray-100')}{/key}
		</div>
		<div class="p-3 space-y-3">
			{#if asking}
				<form
					onsubmit={(e) => {
						e.preventDefault();
						void judge(entry, 'rejected');
					}}
					class="space-y-3"
				>
					<label class="block font-semibold">
						{L('Wat klopt er niet? (mag leeg)', 'What is wrong? (optional)')}
						<input bind:this={reasonField} bind:value={reason} maxlength="200" autocomplete="off" class="field mt-1 font-normal" placeholder={L('Bijvoorbeeld: je bent er niet op te zien', 'For example: you are not in it')} />
					</label>
					<div class="flex gap-2">
						<button type="submit" disabled={busy} class="btn btn-danger flex-1">{L('Nieuwe foto vragen', 'Ask for a new photo')}</button>
						<button type="button" disabled={busy} class="btn btn-quiet" onclick={() => (asking = false)}>{L('Terug', 'Back')}</button>
					</div>
				</form>
			{:else}
				{#if entry.status === 'rejected'}<p class="text-danger-700 font-medium">{L('Nieuwe foto gevraagd', 'New photo requested')}{entry.reason ? `: ${entry.reason}` : ''}</p>{/if}
				<div class="flex gap-2">
					<button type="button" disabled={busy || entry.status === 'ok'} class="btn btn-solid flex-1" onclick={() => judge(entry, 'ok')}><Check size={20} aria-hidden="true" /> {entry.status === 'ok' ? L('Goedgekeurd', 'Approved') : L('Klopt', 'Approve')}</button>
					{#if entry.status !== 'rejected'}<button type="button" disabled={busy} class="btn btn-danger flex-1" onclick={ask}>{L('Klopt niet', 'Not right')}</button>{/if}
				</div>
				<div class="flex items-center justify-between">
					<button type="button" class="btn btn-quiet !px-3" disabled={position === 0} onclick={() => go(position - 1)} aria-label={L('Vorige foto', 'Previous photo')}><ChevronLeft size={20} aria-hidden="true" /></button>
					<p class="text-sm text-gray-600">{position + 1} {L('van', 'of')} {queue.length}</p>
					<button type="button" class="btn btn-quiet !px-3" disabled={position === queue.length - 1} onclick={() => go(position + 1)} aria-label={L('Volgende foto', 'Next photo')}><ChevronRight size={20} aria-hidden="true" /></button>
				</div>
			{/if}
			{#if error}<p role="alert" class="text-danger-700 font-medium">{error}</p>{/if}
		</div>
	{/if}
</dialog>

<style>
	.viewer {
		width: min(44rem, calc(100vw - 1.5rem));
		max-height: calc(100dvh - 1.5rem);
		margin: auto;
	}
	.viewer::backdrop {
		background: rgb(5 20 14 / 0.75);
	}
	.viewer :global(.photo) {
		min-height: 12rem;
		max-height: calc(100dvh - 15.5rem);
		touch-action: pan-y pinch-zoom;
	}
</style>
