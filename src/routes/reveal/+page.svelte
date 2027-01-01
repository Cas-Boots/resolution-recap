<script lang="ts">
	import type { PageData } from './$types';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { L } from '$lib/stores/locale.svelte';
	import Stage from './Stage.svelte';
	import type { Slide } from './slides';

	let { data }: { data: PageData } = $props();

	// The order of the evening: the quiz gives nothing away about the prizes, the prizes nothing about the ranking
	const slides = $derived.by((): Slide[] => {
		const list: Slide[] = [];
		// Without workouts there is no ranking, and so no evening
		if (data.places.length === 0) return list;
		const parts = [data.questions, data.awards, data.places].filter((part) => part.length > 0).length;
		let part = 0;
		if (data.questions.length > 0) {
			list.push({ type: 'part', part: 'quiz', number: ++part, of: parts, count: data.questions.length });
			data.questions.forEach((question, i) => list.push({ type: 'question', question, number: i + 1, of: data.questions.length }));
		}
		if (data.awards.length > 0) {
			list.push({ type: 'part', part: 'awards', number: ++part, of: parts, count: data.awards.length });
			data.awards.forEach((award, i) => list.push({ type: 'award', award, number: i + 1, of: data.awards.length }));
		}
		const people = data.places.reduce((sum, place) => sum + place.people.length, 0);
		list.push({ type: 'part', part: 'ranking', number: ++part, of: parts, count: people });
		data.places.forEach((place, i) => list.push({ type: 'place', place, index: i }));
		list.push({ type: 'standings' });
		return list;
	});

	const parts = $derived(
		slides.flatMap((slide, index) => {
			if (slide.type !== 'part') return [];
			const text = {
				quiz: {
					title: L('De quiz', 'The quiz'),
					detail: L('Eerst iedereen laten raden, dan het antwoord.', 'Let everyone guess first, then show the answer.'),
					count: slide.count === 1 ? L('1 vraag', '1 question') : L(`${slide.count} vragen`, `${slide.count} questions`)
				},
				awards: {
					title: L('De prijzen', 'The prizes'),
					detail: L('Eerst de prijs, dan wie hem wint.', 'First the prize, then who wins it.'),
					count: slide.count === 1 ? L('1 prijs', '1 prize') : L(`${slide.count} prijzen`, `${slide.count} prizes`)
				},
				ranking: {
					title: data.running ? L('De tussenstand', 'The standings so far') : L('De eindstand', 'The final ranking'),
					detail: L('Wie heeft het vaakst gesport? Van de laatste plek naar de eerste.', 'Who worked out most? From last place to first.'),
					count: slide.count === 1 ? L('1 deelnemer', '1 player') : L(`${slide.count} deelnemers`, `${slide.count} players`)
				}
			}[slide.part];
			return [{ index, ...text }];
		})
	);

	// Kept while the stage is closed, so an accidental Escape does not lose your place
	let position = $state({ index: 0, step: 0 });
	let open = $state(false);

	function start(index: number) {
		position = { index, step: 0 };
		open = true;
	}

	// Just after midnight the new, empty season is open while the party is about the old one
	const previous = $derived(
		page.data.seasonSwitch?.seasons
			.filter((s: { year: number }) => s.year < (data.season?.year ?? 0))
			.sort((a: { year: number }, b: { year: number }) => b.year - a.year)[0]
	);
	let switchError = $state(false);

	async function openSeason(seasonId: number) {
		switchError = false;
		const res = await fetch(`${base}/api/view-season`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ seasonId })
		}).catch(() => null);
		if (res?.ok) location.reload();
		else switchError = true;
	}
</script>

<PageHeader
	title={L('Onthulling', 'Reveal')}
	subtitle={L('De uitslag van het jaar, voor op het grote scherm.', 'The results of the year, for the big screen.')}
/>

{#if slides.length === 0}
	<div class="card p-5 space-y-4">
		<h2 class="text-lg font-bold">
			{data.season
				? L(`In ${data.season.year} is nog niet gesport`, `No workouts in ${data.season.year} yet`)
				: L('Er is nog geen seizoen', 'There is no season yet')}
		</h2>
		<p class="text-gray-600">
			{L('Zodra iemand een sport logt, staan hier de quiz, de prijzen en de stand klaar.', 'As soon as someone logs a workout, the quiz, prizes and ranking are ready here.')}
		</p>
		{#if previous}
			<button type="button" onclick={() => openSeason(previous.id)} class="btn btn-solid">
				{L(`Open de onthulling van ${previous.year}`, `Open the ${previous.year} reveal`)}
			</button>
			{#if switchError}
				<p role="alert" class="text-sm text-danger-600">{L('Het seizoen openen lukt niet. Controleer je internet en probeer het opnieuw.', 'The season could not be opened. Check your internet and try again.')}</p>
			{/if}
		{/if}
	</div>
{:else}
	<div class="space-y-5">
		{#if data.running}
			<p class="card p-4 text-gray-700">
				{L(
					`${data.season?.year} loopt nog. Wat je nu laat zien is een tussenstand en verklapt al van alles.`,
					`${data.season?.year} is still running. What you show now is provisional and gives a lot away.`
				)}
			</p>
		{/if}

		<div class="card overflow-hidden">
			<div class="p-5 space-y-4">
				<h2 class="text-lg font-bold">{L('Programma', 'Programme')}</h2>
				<div class="flex flex-wrap gap-2">
					<button type="button" onclick={() => start(0)} class="btn btn-solid flex-1 sm:flex-none">
						{L('Begin de avond', 'Start the evening')}
					</button>
					{#if position.index > 0}
						<button type="button" onclick={() => (open = true)} class="btn btn-quiet flex-1 sm:flex-none">
							{L('Verder waar je was', 'Continue where you were')}
						</button>
					{/if}
				</div>
			</div>
			<ol class="divide-y border-t">
				{#each parts as part, i}
					<li class="px-5 py-4 flex items-center gap-4">
						<span class="score text-3xl w-7 text-brand-600" aria-hidden="true">{i + 1}</span>
						<div class="flex-1 min-w-0">
							<h3 class="font-bold">{part.title}</h3>
							<p class="text-sm text-gray-600">{part.detail}</p>
							<p class="text-sm text-gray-600">{part.count}</p>
						</div>
						<button type="button" onclick={() => start(part.index)} class="btn btn-quiet" aria-label={L(`Begin bij: ${part.title}`, `Start at: ${part.title}`)}>
							{L('Begin hier', 'Start here')}
						</button>
					</li>
				{/each}
			</ol>
		</div>

		<div class="card p-5">
			<h2 class="text-lg font-bold mb-3">{L('Zo bedien je het', 'How to control it')}</h2>
			<dl class="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
				<dt class="font-semibold">{L('Tik, spatie of pijl rechts', 'Tap, space or right arrow')}</dt>
				<dd class="text-gray-600">{L('volgende stap', 'next step')}</dd>
				<dt class="font-semibold">{L('Pijl links', 'Left arrow')}</dt>
				<dd class="text-gray-600">{L('stap terug', 'step back')}</dd>
				<dt class="font-semibold">F</dt>
				<dd class="text-gray-600">{L('volledig scherm', 'full screen')}</dd>
				<dt class="font-semibold">Esc</dt>
				<dd class="text-gray-600">{L('sluiten, je plek blijft bewaard', 'close, your place is kept')}</dd>
			</dl>
		</div>
	</div>
{/if}

{#if open}
	<Stage {slides} places={data.places} running={data.running} year={data.season?.year ?? 0} bind:position onclose={() => (open = false)} />
{/if}
