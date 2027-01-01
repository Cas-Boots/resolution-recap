<script lang="ts">
	import type { PageData } from './$types';
	import { base } from '$app/paths';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { translateMetric } from '$lib/i18n';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { metricEmoji } from '$lib/metrics';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import X from '@lucide/svelte/icons/x';

	let { data }: { data: PageData } = $props();

	type Entry = PageData['entries'][number];
	const PAGE = 30;

	let personId = $state<number | null>(null);
	let shown = $state(PAGE);
	let open = $state<number | null>(null);
	let broken = $state<Record<number, boolean>>({});
	let viewer: HTMLDialogElement | undefined = $state();

	const person = (id: number) => data.people.find((p) => p.id === id)!;
	const matching = $derived(data.entries.filter((e) => personId === null || e.personId === personId));
	const photos = $derived(matching.filter((e) => e.hasPhoto));
	const missing = $derived(data.photoRequired ? matching.filter((e) => !e.hasPhoto) : []);
	const countFor = (id: number) => data.entries.filter((e) => e.hasPhoto && e.personId === id).length;
	const total = $derived(data.entries.filter((e) => e.hasPhoto).length);
	const current = $derived(open === null ? null : (photos[open] ?? null));

	// Newest day first, as the entries already come
	const days = $derived.by(() => {
		const result: { date: string; items: { entry: Entry; index: number }[] }[] = [];
		photos.slice(0, shown).forEach((entry, index) => {
			if (result.at(-1)?.date !== entry.date) result.push({ date: entry.date, items: [] });
			result.at(-1)!.items.push({ entry, index });
		});
		return result;
	});

	function choose(id: number | null) {
		personId = id;
		shown = PAGE;
	}
	function show(index: number) {
		open = index;
		viewer?.showModal();
	}
	function step(by: number) {
		if (open !== null && photos[open + by]) open += by;
	}
	function label(entry: Entry): string {
		const sport = entry.metric.toLowerCase() === 'sporting' && entry.tags ? findSport(canonicalSportTag(entry.tags)) : undefined;
		if (sport) return `${sport.emoji} ${getT().sports[sport.translationKey] ?? sport.englishLabel}`;
		return `${metricEmoji(entry.metric)} ${translateMetric(entry.metric, getLocale())}`;
	}
	const day = (date: string) =>
		new Date(`${date}T12:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
	const photoUrl = (entry: Entry) => `${base}/api/entries/${entry.id}/photo`;
</script>

{#snippet picture(entry: Entry, classes: string)}
	{#if broken[entry.id]}
		<span class="{classes} grid place-items-center bg-gray-200 text-gray-700 text-sm text-center p-2">{L('Foto niet gevonden', 'Photo not found')}</span>
	{:else}
		<img src={photoUrl(entry)} alt={L(`Bewijs van ${person(entry.personId).name}, ${day(entry.date)}`, `Proof from ${person(entry.personId).name}, ${day(entry.date)}`)} loading="lazy" onerror={() => (broken[entry.id] = true)} class={classes} />
	{/if}
{/snippet}

<PageHeader title={L('Bewijs', 'Proof')} subtitle={L('De foto’s bij de logs van iedereen. Alleen jij als tracker ziet ze allemaal.', 'The photos with everyone’s entries. Only you, the tracker, see them all.')}>
	{#if total > 0}
		<p class="mt-5 flex items-baseline gap-x-3">
			<span class="score text-6xl">{total}</span>
			<span class="text-lg">{total === 1 ? L('foto', 'photo') : L('foto’s', 'photos')} {L('in', 'in')} {data.season?.year}</span>
		</p>
	{/if}
</PageHeader>

{#if total === 0 && missing.length === 0}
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
					<span aria-hidden="true">{p.emoji}</span> {p.name} <strong>{countFor(p.id)}</strong>
				</button>
			{/each}
		</div>

		{#if missing.length > 0}
			<section class="rounded-lg bg-danger-50 text-danger-800 px-4 py-3">
				<h2 class="font-bold">{L('Logs zonder foto', 'Entries without a photo')} ({missing.length})</h2>
				<ul class="mt-1 text-sm">
					{#each missing.slice(0, 20) as entry (entry.id)}
						<li>{person(entry.personId).name}, {label(entry)}, {day(entry.date)}</li>
					{/each}
				</ul>
				{#if missing.length > 20}<p class="mt-1 text-sm">{L(`En nog ${missing.length - 20}.`, `And ${missing.length - 20} more.`)}</p>{/if}
			</section>
		{/if}

		{#if photos.length === 0 && personId !== null}
			<p class="card p-6 text-gray-700">{L(`${person(personId).name} heeft nog geen foto ingestuurd.`, `${person(personId).name} has not sent a photo yet.`)}</p>
		{/if}

		{#each days as group (group.date)}
			<section>
				<h2 class="font-bold mb-2">{day(group.date)}</h2>
				<ul class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
					{#each group.items as { entry, index } (entry.id)}
						<li>
							<button type="button" onclick={() => show(index)} class="card w-full overflow-hidden text-left">
								{@render picture(entry, 'block w-full aspect-square object-cover')}
								<span class="block px-3 py-2">
									<span class="block font-bold truncate">{person(entry.personId).emoji} {person(entry.personId).name}</span>
									<span class="block text-sm text-gray-600 truncate">{label(entry)}</span>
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
	onclose={() => (open = null)}
	onclick={(e) => e.target === viewer && viewer?.close()}
	onkeydown={(e) => {
		if (e.key === 'ArrowLeft') step(-1);
		if (e.key === 'ArrowRight') step(1);
	}}
	class="viewer bg-surface text-gray-900 rounded-lg overflow-hidden"
>
	{#if current}
		{#key current.id}{@render picture(current, 'photo block w-full object-contain bg-gray-100')}{/key}
		<div class="p-4 flex items-center gap-2">
			<div class="flex-1 min-w-0">
				<p class="font-bold"><a href="{base}/person/{current.personId}" class="underline underline-offset-4">{person(current.personId).emoji} {person(current.personId).name}</a></p>
				<p class="text-gray-600">{label(current)}, {day(current.date)}</p>
			</div>
			<button type="button" class="btn btn-quiet !px-3" disabled={open === 0} onclick={() => step(-1)} aria-label={L('Vorige foto', 'Previous photo')}><ChevronLeft size={20} aria-hidden="true" /></button>
			<button type="button" class="btn btn-quiet !px-3" disabled={open === photos.length - 1} onclick={() => step(1)} aria-label={L('Volgende foto', 'Next photo')}><ChevronRight size={20} aria-hidden="true" /></button>
			<button type="button" class="btn btn-quiet !px-3" onclick={() => viewer?.close()} aria-label={L('Sluiten', 'Close')}><X size={20} aria-hidden="true" /></button>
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
		max-height: calc(100dvh - 9rem);
	}
</style>
