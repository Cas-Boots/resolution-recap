<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { onMount } from 'svelte';
	import Tally from '#lib/components/Tally.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Maximize from '@lucide/svelte/icons/maximize';
	import Minimize from '@lucide/svelte/icons/minimize';
	import X from '@lucide/svelte/icons/x';
	import type { Place } from './+page.server';
	import { awardText, hasReveal, questionText, type Slide } from './slides';

	interface Props {
		slides: Slide[];
		places: Place[];
		running: boolean;
		year: number;
		/** step 1 = the answer, winner or name is showing */
		position: { index: number; step: number };
		onclose: () => void;
	}

	let { slides, places, running, year, position = $bindable(), onclose }: Props = $props();

	let dialog: HTMLDialogElement;
	let stage: HTMLDivElement;
	let isFullscreen = $state(false);
	let canFullscreen = $state(false);
	let hintShown = $state(false);
	let width = $state(1280);
	let height = $state(720);

	const slide = $derived(slides[position.index]);
	const revealed = $derived(position.step === 1);
	const isLast = $derived(position.index === slides.length - 1);
	const champion = $derived(slide.type === 'place' && slide.place.rank === 1 && revealed);

	onMount(() => {
		dialog.showModal();
		canFullscreen = document.fullscreenEnabled === true;
	});

	function next() {
		if (hasReveal(slide) && !revealed) position = { index: position.index, step: 1 };
		else if (isLast) return dialog.close();
		else position = { index: position.index + 1, step: 0 };
		hintShown = false;
	}

	function previous() {
		if (revealed) position = { index: position.index, step: 0 };
		else if (position.index > 0) {
			const index = position.index - 1;
			position = { index, step: hasReveal(slides[index]) ? 1 : 0 };
		}
		hintShown = false;
	}

	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await stage.requestFullscreen();
		} catch {
			// The browser refuses; the stage already fills the window
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
		const onOtherButton = event.target instanceof HTMLElement && event.target.closest('button:not([data-next])');
		switch (event.key) {
			case ' ':
			case 'Enter':
				if (onOtherButton) return;
				next();
				break;
			case 'ArrowRight':
			case 'PageDown':
				// On the very last slide only the button closes the stage
				if (!isLast) next();
				break;
			case 'ArrowLeft':
			case 'PageUp':
				previous();
				break;
			case 'f':
			case 'F':
				void toggleFullscreen();
				break;
			default:
				return;
		}
		event.preventDefault();
	}

	const nextLabel = $derived.by(() => {
		if (isLast) return L('Klaar', 'Done');
		if (revealed || !hasReveal(slide)) return L('Volgende', 'Next');
		if (slide.type === 'question') return L('Toon antwoord', 'Show answer');
		if (slide.type === 'award') return L('Toon winnaar', 'Show winner');
		return L('Toon naam', 'Show name');
	});

	const counter = $derived.by(() => {
		switch (slide.type) {
			case 'question':
				return L(`Vraag ${slide.number} van ${slide.of}`, `Question ${slide.number} of ${slide.of}`);
			case 'award':
				return L(`Prijs ${slide.number} van ${slide.of}`, `Prize ${slide.number} of ${slide.of}`);
			case 'place':
				return running ? L('De tussenstand', 'The standings so far') : L('De eindstand', 'The final ranking');
			default:
				return `Recap ${year}`;
		}
	});

	const partText = $derived.by(() => {
		if (slide.type !== 'part') return null;
		const { part, count } = slide;
		if (part === 'quiz') {
			return {
				title: L('De quiz', 'The quiz'),
				detail: L(`${count} ${count === 1 ? 'vraag' : 'vragen'} over ${year}. Pen en papier klaar?`, `${count} ${count === 1 ? 'question' : 'questions'} about ${year}. Pen and paper ready?`)
			};
		}
		if (part === 'awards') {
			return {
				title: L('De prijzen', 'The prizes'),
				detail: L(`${count} ${count === 1 ? 'prijs' : 'prijzen'}. Roep wie jij denkt dat hem krijgt.`, `${count} ${count === 1 ? 'prize' : 'prizes'}. Shout out who you think gets it.`)
			};
		}
		return {
			title: running ? L('De tussenstand', 'The standings so far') : L('De eindstand', 'The final ranking'),
			detail: L('Wie heeft het vaakst gesport? We beginnen onderaan.', 'Who worked out most? We start at the bottom.')
		};
	});

	const award = $derived(slide.type === 'award' ? awardText(slide.award) : null);
	const question = $derived(slide.type === 'question' ? questionText(slide.question) : null);

	/** Best place first; a place stays empty until its turn */
	const board = $derived(
		places.flatMap((place, i) => {
			const shown = slide.type === 'standings' || (slide.type === 'place' && (i < slide.index || (i === slide.index && revealed)));
			return place.people.map((person) => ({ ...person, rank: place.rank, count: place.count, shown }));
		}).reverse()
	);

	/** Height of a tally mark so that the whole count fills about a fifth of the screen */
	function markHeight(count: number, share = 0.2): number {
		const bundles = Math.ceil(count / 5);
		const sideBySide = height <= 500 && width > height;
		const area = Math.min(width * (sideBySide ? 0.4 : 0.88), 1500) * height * share;
		return Math.max(9, Math.min(height * 0.11, width * 0.16, Math.sqrt(area / (1.7 * bundles))));
	}

	const longest = (people: { name: string }[]) => Math.max(...people.map((p) => p.name.length));
	const medal = (rank: number) => ['🥇', '🥈', '🥉'][rank - 1] ?? '';
</script>

<svelte:window {onkeydown} bind:innerWidth={width} bind:innerHeight={height} />
<svelte:document onfullscreenchange={() => (isFullscreen = !!document.fullscreenElement)} />

{#snippet tally(count: number, share?: number)}
	{#if count > 0 && count <= 1500}
		<div class="marks" style="--mark: {markHeight(count, share)}px"><Tally {count} class="justify-center" /></div>
	{/if}
{/snippet}

{#snippet names(people: { name: string; emoji: string; goal?: number | null }[], count: number | null)}
	<div class="names" style="--len: {longest(people)}; --people: {people.length}">
		{#each people as person}
			<div>
				<p class="score name"><span class="face"><Avatar name={person.name} emoji={person.emoji} size="1.1em" /></span>{person.name}</p>
				{#if count !== null && person.goal}
					<p class="small mt-[1vh]">
						{count >= person.goal
							? L(`Doel van ${person.goal} gehaald`, `Reached the goal of ${person.goal}`)
							: L(`Doel van ${person.goal} niet gehaald`, `Missed the goal of ${person.goal}`)}
					</p>
				{/if}
			</div>
		{/each}
	</div>
{/snippet}

<dialog bind:this={dialog} {onclose} aria-label={L('Onthulling', 'Reveal')}>
	<div bind:this={stage} class={['stage', { gold: champion }]}>
		<div class="pitch" aria-hidden="true"></div>
		{#if champion}<div class="flood" aria-hidden="true"></div>{/if}

		<!-- Tap anywhere to continue. The labelled button below does the same for keyboard and screen reader. -->
		<button type="button" data-next tabindex="-1" aria-hidden="true" class="absolute inset-0 w-full" onclick={(e) => e.detail < 2 && next()}></button>

		<div class="bar">
			<p class="small flex-1">{counter}</p>
			{#if canFullscreen}
				<button type="button" onclick={toggleFullscreen} class="tool">
					{#if isFullscreen}<Minimize size={22} aria-hidden="true" />{:else}<Maximize size={22} aria-hidden="true" />{/if}
					<span class="max-sm:sr-only">{isFullscreen ? L('Venster', 'Window') : L('Volledig scherm', 'Full screen')}</span>
				</button>
			{/if}
			<button type="button" onclick={() => dialog.close()} class="tool" aria-label={L('Sluiten', 'Close')}><X size={24} aria-hidden="true" /></button>
		</div>

		<div class="scene" aria-live="polite">
			{#key position.index}
				{#if slide.type === 'part'}
					<div class="w-full">
						{#if slide.of > 1}<p class="small">{L(`Deel ${slide.number} van ${slide.of}`, `Part ${slide.number} of ${slide.of}`)}</p>{/if}
						<h2 class="score huge">{partText?.title}</h2>
						<p class="lead mt-[3vh]">{partText?.detail}</p>
					</div>
				{:else if question && slide.type === 'question'}
					<div class="split">
						<h2 class="question">{question.question}</h2>
						<div class={['frame', { open: revealed }]}>
							{#if revealed}
								<p class="score answer wipe" style="--len: {question.answer.length}">{question.answer}</p>
								<p class="lead">{question.unit}</p>
								{#if slide.question.kind !== 'bestMonth'}{@render tally(slide.question.answer, 0.13)}{/if}
							{:else if hintShown}
								<p class="lead">{question.hint}</p>
							{:else if question.hint}
								<button type="button" onclick={() => (hintShown = true)} class="tool small pointer-events-auto">{L('Geef een hint', 'Give a hint')}</button>
							{/if}
						</div>
					</div>
				{:else if award && slide.type === 'award'}
					<div class="split">
						<div>
							<p class="emoji" aria-hidden="true">{award.emoji}</p>
							<h2 class="score title">{award.title}</h2>
							<p class="lead mt-[1.5vh]">{award.description}</p>
						</div>
						<div class={['frame', { open: revealed }]}>
							{#if revealed}
								<div class="plate wipe">{@render names(slide.award.winners, null)}</div>
								<p class="lead font-bold mt-[2vh]">{award.value}</p>
								{@render tally(slide.award.value, 0.07)}
							{/if}
						</div>
					</div>
				{:else if slide.type === 'place'}
					<div class="split">
						<div>
							<h2 class="score title">
								{medal(slide.place.rank)}
								{slide.place.people.length > 1
									? L(`Gedeelde plek ${slide.place.rank}`, `Shared place ${slide.place.rank}`)
									: L(`Plek ${slide.place.rank}`, `Place ${slide.place.rank}`)}
							</h2>
							{@render tally(slide.place.count, 0.14)}
							<p class="lead late mt-[1vh]">
								{#if slide.place.count === 0}{L('Nog nooit gesport dit jaar', 'No workouts this year')}
								{:else}<strong class="score count">{slide.place.count}</strong> {L('keer gesport', slide.place.count === 1 ? 'workout' : 'workouts')}{/if}
							</p>
						</div>
						<div class={['frame', { open: revealed }]}>
							{#if revealed}
								<div class="wipe w-full">{@render names(slide.place.people, slide.place.count)}</div>
							{:else}
								<p class="lead">{slide.place.people.length > 1 ? L('Wie zijn dit?', 'Who are they?') : L('Wie is dit?', 'Who is this?')}</p>
							{/if}
						</div>
					</div>
				{:else if slide.type === 'standings'}
					<div class="w-full max-w-[1500px] max-h-full overflow-y-auto pointer-events-auto">
						<h2 class="score title mb-[2.5vh]">{running ? L(`Tussenstand ${year}`, `Standings ${year}`) : L(`Eindstand ${year}`, `Final ranking ${year}`)}</h2>
						<ol class="standings" style="--rows: {board.length}">
							{#each board as person}
								<li class={{ first: person.rank === 1 }}>
									<span class="w-[1.6em] shrink-0 text-left score">{person.rank}</span>
									<span class="flex-1 min-w-0 text-left truncate font-bold"><Avatar name={person.name} emoji={person.emoji} /> {person.name}</span>
									{#if person.goal}
										<span class="goal">
											{person.count >= person.goal ? L('doel gehaald', 'goal reached') : L(`doel ${person.goal}`, `goal ${person.goal}`)}
										</span>
									{/if}
									<span class="score w-[2.4em] text-right">{person.count}</span>
								</li>
							{/each}
						</ol>
					</div>
				{/if}
			{/key}
		</div>

		{#if slide.type === 'place'}
			<ol class="board" aria-label={L('Al onthuld', 'Revealed so far')}>
				{#each board as person}
					<li class={{ filled: person.shown }}>
						{#if person.shown}
							<span class="score">{person.rank}</span>
							<Avatar name={person.name} emoji={person.emoji} />
							<span class="max-sm:sr-only truncate">{person.name}</span>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}

		<div class="bar">
			<button type="button" onclick={previous} disabled={position.index === 0 && !revealed} class="tool" aria-label={L('Stap terug', 'Step back')}>
				<ChevronLeft size={24} aria-hidden="true" />
			</button>
			<div class="track" aria-hidden="true"><div style="width: {((position.index + (revealed ? 1 : 0.5)) / slides.length) * 100}%"></div></div>
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" data-next autofocus onclick={next} class="tool next">
				{nextLabel}{#if !isLast}<ChevronRight size={22} aria-hidden="true" />{/if}
			</button>
		</div>
	</div>
</dialog>

<style>
	dialog {
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		background: var(--color-field);
	}
	.stage {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 1.5vh;
		width: 100%;
		height: 100%;
		padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, 2.5vw) max(0.75rem, env(safe-area-inset-bottom));
		overflow: hidden;
		background: var(--color-field);
		color: #fff;
		text-align: center;
	}
	.stage.gold {
		color: var(--color-gold-ink);
	}
	.stage > * {
		position: relative;
	}

	/* The halfway line and centre circle of a pitch */
	.pitch {
		position: absolute;
		inset: 0;
		border-top: 3px solid rgb(255 255 255 / 0.13);
		top: 50%;
	}
	.pitch::after {
		content: '';
		position: absolute;
		left: 50%;
		top: -3px;
		width: 62vmin;
		height: 62vmin;
		border: 3px solid rgb(255 255 255 / 0.13);
		border-radius: 50%;
		translate: -50% -50%;
	}
	.flood {
		position: absolute;
		inset: 0;
		background: var(--color-gold);
		animation: flood 0.9s cubic-bezier(0.3, 0, 0.2, 1);
	}
	.stage > button.absolute {
		position: absolute;
		cursor: default;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
		pointer-events: none;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 3rem;
		min-width: 3rem;
		padding: 0.35em 0.9em;
		border: 2px solid rgb(255 255 255 / 0.5);
		border-radius: 0.5rem;
		font-weight: 650;
		pointer-events: auto;
	}
	.tool:hover:not(:disabled) {
		background: rgb(255 255 255 / 0.14);
	}
	.tool:disabled {
		opacity: 0.35;
	}
	.gold .tool {
		border-color: currentColor;
	}
	.next {
		background: #fff;
		border-color: #fff;
		color: #0b3527;
		min-width: 9.5rem;
		font-size: clamp(1rem, 1.3vw, 1.5rem);
	}
	.next:hover:not(:disabled) {
		background: #e7f3ec;
	}
	.gold .next {
		background: var(--color-gold-ink);
		border-color: var(--color-gold-ink);
		color: #fff;
	}
	.track {
		flex: 1;
		height: 4px;
		border-radius: 2px;
		background: rgb(255 255 255 / 0.25);
	}
	.track div {
		height: 100%;
		border-radius: 2px;
		background: currentColor;
		transition: width 0.3s;
	}
	.gold .track {
		background: rgb(53 38 2 / 0.25);
	}

	.scene {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}
	/* Question above, answer below. The lower half keeps its place, so nothing jumps on the reveal */
	.split {
		width: 100%;
		max-width: 1600px;
		height: 100%;
		display: grid;
		grid-template-rows: 1fr 1fr;
		gap: 2vh;
		align-items: center;
		justify-items: center;
	}
	.split > * {
		max-width: 100%;
	}
	.frame {
		width: 100%;
		height: 100%;
		max-width: 1200px;
		padding: 1.5vh 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		border: 4px dashed rgb(255 255 255 / 0.45);
		border-radius: 1rem;
	}
	.frame.open {
		border-color: transparent;
	}

	.small {
		font-size: clamp(1rem, min(2vw, 3.4vh), 2.25rem);
		font-weight: 600;
	}
	.lead {
		font-size: clamp(1.15rem, min(2.7vw, 4.4vh), 3.25rem);
		line-height: 1.25;
		text-wrap: balance;
	}
	.question {
		font-size: clamp(1.75rem, min(5vw, 8.5vh), 6rem);
		font-weight: 750;
		line-height: 1.12;
	}
	.title {
		font-size: clamp(2.1rem, min(6.5vw, 11vh), 8rem);
		line-height: 1.05;
	}
	.huge {
		font-size: clamp(3rem, min(11vw, 22vh), 15rem);
		line-height: 1;
		margin-top: 1vh;
	}
	.emoji {
		font-size: clamp(3rem, 13vh, 9rem);
		line-height: 1.15;
	}
	.count {
		font-size: 1.7em;
	}
	/* As large as the text allows: about 0.75em per letter */
	.answer {
		font-size: min(20vh, calc(88vw / (var(--len) * 0.78)), 14rem);
	}
	.names {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1vh 4vw;
	}
	.name {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25em;
		white-space: nowrap;
		font-size: min(calc(19vh / (0.55 + var(--people) * 0.45)), calc(76vw / (var(--len) * 0.72 + 1.3)), 11rem);
	}
	.plate {
		max-width: 100%;
		padding: 1.2vh min(3vw, 3rem);
		border-radius: 0.75rem;
		background: var(--color-gold);
		color: var(--color-gold-ink);
	}

	.marks {
		margin-top: 1.5vh;
		animation: wipe 1.3s linear;
	}
	.marks :global(span) {
		gap: calc(var(--mark) * 0.25) calc(var(--mark) * 0.35);
	}
	.marks :global(svg) {
		width: calc(var(--mark) * 1.15);
		height: var(--mark);
	}
	/* The number comes after the tallies have been drawn */
	.late {
		animation: appear 0.3s 1.1s both;
	}
	.wipe {
		animation: wipe 0.6s ease-out;
	}

	.board {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		pointer-events: none;
	}
	.board li {
		flex: 1;
		min-width: 0;
		max-width: 16rem;
		min-height: clamp(2.75rem, 7vh, 4.5rem);
		padding: 0 0.4rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		border: 2px dashed rgb(255 255 255 / 0.35);
		border-radius: 0.5rem;
		font-size: clamp(0.95rem, 1.5vw, 1.75rem);
		font-weight: 650;
	}
	.board li.filled {
		border: 2px solid currentColor;
	}

	.standings {
		font-size: clamp(1.15rem, min(3.4vw, calc(62vh / var(--rows) * 0.42)), 3.5rem);
	}
	.standings li {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.42em 0.7em;
		border-bottom: 2px solid rgb(255 255 255 / 0.25);
	}
	.standings li:last-child {
		border-bottom: 0;
	}
	.standings li.first {
		background: var(--color-gold);
		color: var(--color-gold-ink);
		border-radius: 0.35em;
		border-bottom-color: transparent;
	}
	.goal {
		font-size: max(0.875rem, 0.6em);
		white-space: nowrap;
	}

	/* A phone on its side: prize left, winner right */
	@media (max-height: 500px) and (orientation: landscape) {
		.split {
			grid-template: minmax(0, 1fr) / 1fr 1fr;
			gap: 1rem;
		}
		.emoji {
			font-size: 2.5rem;
		}
		.title,
		.question {
			font-size: 1.75rem;
		}
		.name {
			font-size: min(calc(30vh / (0.55 + var(--people) * 0.45)), calc(36vw / (var(--len) * 0.72 + 1.3)));
		}
		.answer {
			font-size: min(28vh, calc(40vw / (var(--len) * 0.78)));
		}
		.board li {
			min-height: 2rem;
		}
	}

	@keyframes wipe {
		from {
			clip-path: inset(0 100% 0 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@keyframes flood {
		from {
			clip-path: circle(0 at 50% 65%);
		}
		to {
			clip-path: circle(120% at 50% 65%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.late {
			animation: none;
		}
	}
</style>
