<script lang="ts">
	import { formatDay } from '#lib/dates.ts';
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { onMount } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { setStories } from '#lib/photoSets.ts';
	import { postStories } from '#lib/posts.ts';
	import { findSport } from '#lib/sports.ts';
	import { getDateLocale, getT, L } from '#lib/stores/locale.svelte.ts';
	import { mostAlike, profiles, type Profile } from '#lib/profiles.ts';
	import { perMonth, topSports } from '#lib/yearStory.ts';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Maximize from '@lucide/svelte/icons/maximize';
	import Minimize from '@lucide/svelte/icons/minimize';
	import X from '@lucide/svelte/icons/x';
	import type { Film } from '#lib/server/film.ts';
	import Race from './Race.svelte';
	import YearGrid from './YearGrid.svelte';

	interface Props {
		film: Film;
		/** Kept by the page, so an accidental Escape does not lose your place */
		index: number;
		onclose: () => void;
	}
	let { film, index = $bindable(), onclose }: Props = $props();

	const WALL = 40;

	let dialog: HTMLDialogElement;
	let stage: HTMLDivElement;
	let isFullscreen = $state(false);
	let canFullscreen = $state(false);

	const workouts = $derived(film.logs.filter((l) => !l.cake));
	const cakes = $derived(film.logs.length - workouts.length);
	const pictures = $derived([...film.photos.map((p) => p.post), ...film.sets].reduce((sum, p) => sum + p.photos.length, 0));
	/** Spread over the whole set, so not just the first hour of the party */
	const spread = <T,>(list: T[], max: number): T[] => (list.length <= max ? list : Array.from({ length: max }, (_, i) => list[Math.floor((i * list.length) / max)]));
	const moments = $derived(film.sets.map((set) => ({ ...set, stories: spread(setStories(set, ''), 12) })));
	const sports = $derived(topSports(film.logs, 7));
	const goals = $derived(
		film.people
			.map((p, i) => ({ ...p, count: workouts.filter((l) => l.person === i).length }))
			.flatMap((p) => (p.goal ? [{ ...p, goal: p.goal, part: p.count / p.goal }] : []))
			.sort((a, b) => b.part - a.part)
	);
	const reached = $derived(goals.filter((g) => g.part >= 1).length);
	const widest = $derived(Math.max(1, ...goals.map((g) => g.part)));
	const sportName = (sport: string | null) => {
		const known = sport ? findSport(sport) : undefined;
		return known ? (getT().sports[known.translationKey] ?? known.englishLabel) : L('Andere sporten', 'Other sports');
	};
	const byLove = $derived([...film.photos].sort((a, b) => b.love - a.love || b.day - a.day));
	// At least half is for the workouts, if there are that many
	const fromSets = $derived(spread(film.sets.flatMap((set) => setStories(set, '')), Math.max(WALL / 2, WALL - film.photos.length)));
	const wall = $derived([...byLove.slice(0, WALL - fromSets.length).sort((a, b) => a.day - b.day).map((p) => postStories(p.post, '')[0]), ...fromSets]);
	const portraits = $derived(
		film.people.flatMap((person, i) => {
			const own = film.logs.filter((l) => l.person === i);
			const count = own.filter((l) => !l.cake).length;
			if (own.length === 0) return [];
			const months = perMonth(film.logs, i);
			const best = byLove.find((p) => p.person === i);
			return [{ person, count, cakes: own.length - count, months, sport: topSports(own, 99)[0] ?? null, photo: best ? postStories(best.post, '')[0] : null, caption: best?.post.caption }];
		})
	);

	const types = $derived(profiles(film.logs, film.people.length, film.year, film.days));
	const alike = $derived(mostAlike(film.logs, film.people.length, film.year, film.days));
	/** In another order than the portraits, so the order does not give it away */
	const riddles = $derived([...types].sort((a, b) => a.trait.localeCompare(b.trait)));
	/** A title, what it is based on and how the others compare */
	function typeOf(p: Profile): [string, string, string] {
		const percent = (n: number) => `${Math.round(n * 100)}%`;
		const part = percent(p.value);
		const rest = L(`de rest ${percent(p.others)}`, `the others ${percent(p.others)}`);
		const average = p.others.toLocaleString(getDateLocale(), { maximumFractionDigits: p.others < 10 ? 1 : 0 });
		const restCount = L(`de rest gemiddeld ${average}`, `the others ${average} on average`);
		const day = new Intl.DateTimeFormat(getDateLocale(), { weekday: 'long' }).format(new Date(2023, 0, 1 + p.weekday)); // 1 January 2023 was a Sunday
		switch (p.trait) {
			case 'weekend': return [L('De weekendstrijder', 'The weekend warrior'), L(`${part} in het weekend`, `${part} at the weekend`), rest];
			case 'weekday': return [L(`De ${day}sporter`, `The ${day} regular`), L(`${part} op ${day}`, `${part} on ${day}`), rest];
			case 'january': return [L('De goede voornemens', 'The New Year’s resolution'), L(`${part} in januari`, `${part} in January`), rest];
			case 'summer': return [L('De zomersporter', 'The summer athlete'), L(`${part} in de zomer`, `${part} in summer`), rest];
			case 'finish': return [L('De eindsprinter', 'The strong finisher'), L(`${part} in november en december`, `${part} in November and December`), rest];
			case 'steady': return [L('De metronoom', 'The metronome'), L(`Sportte in ${part} van de weken`, `Worked out in ${part} of the weeks`), rest];
			case 'variety': return [L('De duizendpoot', 'The all-rounder'), L(`${p.value} verschillende sporten`, `${p.value} different ${p.value === 1 ? 'sport' : 'sports'}`), restCount];
			case 'specialist': return [L('De specialist', 'The specialist'), `${part} ${sportName(p.sport)}`, rest];
			case 'cake': return [L('De taartliefhebber', 'The cake lover'), L(`${part} van alles was taart`, `${part} of everything was cake`), rest];
			case 'double': return [L('De dubbelganger', 'The double shifter'), L(`${p.value} ${p.value === 1 ? 'dag' : 'dagen'} met meer dan één keer sport`, `More than one workout on ${p.value} ${p.value === 1 ? 'day' : 'days'}`), restCount];
			case 'allround': return [L('De stille kracht', 'The quiet force'), L(`${p.value} keer gesport`, `${p.value} workouts`), restCount];
		}
	}

	type Scene = { kind: 'start' | 'race' | 'grid' | 'sports' | 'goals' | 'guess' | 'types' | 'end' } | { kind: 'portrait' | 'moment'; number: number };
	const scenes = $derived<Scene[]>([
		{ kind: 'start' },
		{ kind: 'race' },
		{ kind: 'grid' },
		{ kind: 'sports' },
		...(goals.length > 0 ? [{ kind: 'goals' as const }] : []),
		...(types.length > 0 ? [{ kind: 'guess' as const }, { kind: 'types' as const }] : []),
		...moments.map((_, number) => ({ kind: 'moment' as const, number })),
		...portraits.map((_, number) => ({ kind: 'portrait' as const, number })),
		{ kind: 'end' }
	]);
	const scene = $derived(scenes[Math.min(index, scenes.length - 1)]);
	const isLast = $derived(index >= scenes.length - 1);

	const monthName = (month: number, style: 'long' | 'narrow') => formatDay(new Date(film.year, month, 1), getDateLocale(), { month: style });

	onMount(() => {
		dialog.showModal();
		canFullscreen = document.fullscreenEnabled === true;
	});

	function next() {
		if (isLast) dialog.close();
		else index++;
	}
	function previous() {
		if (index > 0) index--;
	}
	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await stage.requestFullscreen();
		} catch {
			// The browser refuses; the film already fills the window
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement;
		// The slider and the other buttons keep their own keys
		if (target.closest?.('input') || ([' ', 'Enter'].includes(event.key) && target.closest?.('button:not([data-next])'))) return;
		if ([' ', 'Enter'].includes(event.key)) next();
		else if (['ArrowRight', 'PageDown'].includes(event.key)) {
			if (!isLast) next();
		} else if (['ArrowLeft', 'PageUp'].includes(event.key)) previous();
		else if (event.key.toLowerCase() === 'f') void toggleFullscreen();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window {onkeydown} />
<svelte:document onfullscreenchange={() => (isFullscreen = !!document.fullscreenElement)} />

<dialog bind:this={dialog} {onclose} aria-label={L(`De film van ${film.year}`, `The film of ${film.year}`)}>
	<div bind:this={stage} class="stage">
		<!-- Tap anywhere to continue. The labelled button below does the same for keyboard and screen reader. -->
		<button type="button" data-next tabindex="-1" aria-hidden="true" class="anywhere" onclick={(e) => e.detail < 2 && next()}></button>

		<div class="bar">
			<p class="flex-1 font-semibold">{film.running ? L(`${film.year} tot nu toe`, `${film.year} so far`) : film.year}</p>
			{#if canFullscreen}
				<button type="button" onclick={toggleFullscreen} class="tool" aria-label={isFullscreen ? L('Venster', 'Window') : L('Volledig scherm', 'Full screen')}>
					{#if isFullscreen}<Minimize size={22} aria-hidden="true" />{:else}<Maximize size={22} aria-hidden="true" />{/if}
				</button>
			{/if}
			<button type="button" onclick={() => dialog.close()} class="tool" aria-label={L('Sluiten', 'Close')}><X size={24} aria-hidden="true" /></button>
		</div>

		{#key index}
			<div class="scene">
				{#if scene.kind === 'start'}
					<div>
						<p class="lead">{L('Dit deden we samen in', 'What we did together in')} {film.year}</p>
						<p class="score hero">{workouts.length}</p>
						<p class="score title">{L('keer gesport', workouts.length === 1 ? 'workout' : 'workouts')}</p>
						<p class="lead mt-[4vh]">
							{L(`En ${cakes} keer taart gegeten.`, `And we had cake ${cakes} ${cakes === 1 ? 'time' : 'times'}.`)}
							{#if pictures > 0}<br />{L(`Met ${pictures} ${pictures === 1 ? 'foto' : 'foto’s'} als herinnering.`, `With ${pictures} ${pictures === 1 ? 'photo' : 'photos'} to remember it by.`)}{/if}
						</p>
					</div>
				{:else if scene.kind === 'race'}
					<Race {film} />
				{:else if scene.kind === 'grid'}
					<YearGrid {film} />
				{:else if scene.kind === 'sports'}
					<div class="chart">
						<h2 class="score title">{L('Dit was onze sport', 'Our favourite sport')}</h2>
						<ol style="--n: {sports.length}">
							{#each sports as s, i}
								<li>
									<span class="label">{#if s.sport}<ActivityIcon sport={s.sport} />{/if} {sportName(s.sport)}</span>
									<span class="lane"><i class={{ gold: i === 0 }} style="width: {(s.count / Math.max(...sports.map((x) => x.count))) * 100}%; --i: {i}"></i><b class="score">{s.count}</b></span>
								</li>
							{/each}
						</ol>
					</div>
				{:else if scene.kind === 'goals'}
					<div class="chart">
						<h2 class="score title">{film.running ? L('Zo ver zijn we met onze doelen', 'How far we are with our goals') : reached === goals.length ? L('Iedereen haalde het doel!', 'Everybody reached their goal!') : L(`${reached} van de ${goals.length} haalden hun doel`, `${reached} of ${goals.length} reached their goal`)}</h2>
						<ol style="--n: {goals.length}">
							{#each goals as g, i}
								<li>
									<span class="label"><Avatar name={g.name} emoji={g.emoji} /> {g.name}</span>
									<span class="lane"><span class="track" style="width: {100 / widest}%"></span><i class={{ gold: g.part >= 1 }} style="width: {(g.part / widest) * 100}%; --i: {i}"></i>{#if g.part > 1}<span class="line" style="left: {100 / widest}%"></span>{/if}</span>
									<span class="value"><b class="score">{g.count}</b> {L('van', 'of')} {g.goal}</span>
								</li>
							{/each}
						</ol>
						{#if goals.some((g) => g.part > 1)}<p class="note">{L('Het streepje in een gouden balk is het doel.', 'The notch in a golden bar is the goal.')}</p>{/if}
					</div>
				{:else if scene.kind === 'guess' || scene.kind === 'types'}
					{const open = $derived(scene.kind === 'types')}
					<div class="chart">
						<h2 class="score title">{open ? L('Dit zijn we!', 'This is us!') : L('Wie is wie?', 'Who is who?')}</h2>
						<ul class="types">
							{#each riddles as p, i (p.person)}
								{const [title, why, rest] = $derived(typeOf(p))}
								{const person = $derived(film.people[p.person])}
								<li style="--i: {i}" class={{ open }}>
									<span class="face">{#if open}<Avatar name={person.name} emoji={person.emoji} size="2.2em" />{:else}<span class="score" aria-hidden="true">?</span>{/if}</span>
									<span><strong>{title}{#if open}: {person.name}{/if}</strong><small>{why}, {rest}</small></span>
								</li>
							{/each}
						</ul>
						{#if !open}
							<p class="lead alike">{L('Raad eerst, dan pas verder.', 'Guess first, then continue.')}</p>
						{:else if alike}
							{const [a, b] = $derived(alike.pair.map((i) => film.people[i].name))}
							<p class="lead alike">{L(`${a} en ${b} lijken het meest op elkaar`, `${a} and ${b} are most alike`)}{#if alike.sport}: {L('allebei vaak', 'both often')} <ActivityIcon sport={alike.sport} /> {sportName(alike.sport)}{/if}.</p>
						{/if}
					</div>
				{:else if scene.kind === 'moment'}
					{const m = $derived(moments[scene.number])}
					<div class="end">
						<div>
							<h2 class="score title">{m.title}</h2>
							<p class="lead">{formatDay(new Date(`${m.takenOn}T12:00:00`), getDateLocale(), { day: 'numeric', month: 'long' })}</p>
						</div>
						<div class="wall big" aria-hidden="true">{#each m.stories as s, i}<img src={s.small} alt="" style="--i: {i}" />{/each}</div>
						{#if m.text}<p class="story">{m.text}</p>{/if}
					</div>
				{:else if scene.kind === 'portrait'}
					{const p = $derived(portraits[scene.number])}
					{const top = $derived(Math.max(...p.months))}
					{const best = $derived(p.months.flatMap((count, m) => (count === top ? [m] : [])))}
					<div class={['portrait', { alone: !p.photo }]}>
						{#if p.photo}
							<figure><img src={p.photo.src} alt={p.photo.alt} />{#if p.caption}<figcaption>“{p.caption}”</figcaption>{/if}</figure>
						{/if}
						<div class="facts">
							<h2 class="score title"><Avatar name={p.person.name} emoji={p.person.emoji} size="1.2em" /> {p.person.name}</h2>
							<p class="lead">
								<strong>{L(`${p.count} keer gesport`, `${p.count} ${p.count === 1 ? 'workout' : 'workouts'}`)}</strong>{#if p.sport}, {L('meestal', 'mostly')} <span class="whitespace-nowrap"><ActivityIcon sport={p.sport.sport} /> {sportName(p.sport.sport)}</span>{/if}{#if p.cakes > 0}.<br />{L(`${p.cakes} keer taart`, `Cake ${p.cakes} ${p.cakes === 1 ? 'time' : 'times'}`)}{/if}.
							</p>
							{#if top > 0}
								<p class="lead mt-[2vh]">{best.length > 1 ? L('Beste maanden:', 'Best months:') : L('Beste maand:', 'Best month:')} <strong>{new Intl.ListFormat(getDateLocale()).format(best.map((m) => monthName(m, 'long')))}</strong>, {L(`${top} keer`, `${top} ${top === 1 ? 'time' : 'times'}`)}</p>
								<div class="months" aria-hidden="true">
									{#each p.months as count, m}
										<span title="{monthName(m, 'long')}: {count}"><b><i class={{ gold: count === top }} style="height: {(count / top) * 100}%; --i: {m}"></i></b><small>{monthName(m, 'narrow')}</small></span>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				{:else}
					<div class="end">
						{#if wall.length > 0}
							<div class="wall" aria-hidden="true">{#each wall as s, i}<img src={s.small} alt="" style="--i: {i}" />{/each}</div>
						{/if}
						<p class="score title thanks">{film.running ? L(`Dit was ${film.year} tot nu toe`, `That was ${film.year} so far`) : L(`Dat was ${film.year}. Op naar ${film.year + 1}!`, `That was ${film.year}. On to ${film.year + 1}!`)}</p>
					</div>
				{/if}
			</div>
		{/key}

		<div class="bar">
			<button type="button" onclick={previous} disabled={index === 0} class="tool" aria-label={L('Stap terug', 'Step back')}><ChevronLeft size={24} aria-hidden="true" /></button>
			<div class="progress" aria-hidden="true"><div style="width: {((index + 1) / scenes.length) * 100}%"></div></div>
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" data-next autofocus onclick={next} class="tool next">{isLast ? L('Klaar', 'Done') : L('Volgende', 'Next')}{#if !isLast}<ChevronRight size={22} aria-hidden="true" />{/if}</button>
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
		gap: 2vh;
		width: 100%;
		height: 100%;
		padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, 3vw) max(0.75rem, env(safe-area-inset-bottom));
		overflow: hidden;
		background: var(--color-field);
		color: #fff;
		text-align: center;
	}
	.anywhere {
		position: absolute;
		inset: 0;
		cursor: default;
	}
	.bar {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		font-size: clamp(1rem, 1.5vw, 1.6rem);
		text-align: left;
		pointer-events: none;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-width: 3rem;
		min-height: 3rem;
		padding: 0.35em 0.6em;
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
	.next,
	.next:hover:not(:disabled) {
		min-width: 8.5rem;
		background: #fff;
		color: #0b3527;
	}
	.progress {
		flex: 1;
		height: 4px;
		border-radius: 2px;
		background: rgb(255 255 255 / 0.25);
	}
	.progress div {
		height: 100%;
		border-radius: 2px;
		background: #fff;
		transition: width 0.3s;
	}
	.scene {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
		animation: appear 0.4s;
	}

	.hero {
		font-size: min(38vh, 34vw);
		line-height: 1.05;
	}
	.title {
		font-size: clamp(1.9rem, min(5.5vw, 9vh), 6.5rem);
		line-height: 1.08;
		text-wrap: balance;
	}
	.lead {
		font-size: clamp(1.15rem, min(2.5vw, 4.2vh), 3rem);
		line-height: 1.35;
	}

	.chart {
		width: 100%;
		max-width: 1400px;
	}
	.chart ol {
		margin-top: 4vh;
		font-size: clamp(1rem, min(2.6vw, calc(30vh / var(--n))), 2.75rem);
	}
	.chart li {
		display: flex;
		align-items: center;
		gap: 0.7em;
		padding-block: 0.38em;
	}
	.label {
		width: 9.5em;
		flex: none;
		font-weight: 650;
		text-align: left;
	}
	.lane {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.4em;
	}
	.chart li > .lane:last-child {
		padding-right: 2.6em;
	}
	.lane i {
		position: relative;
		flex: none;
		height: 1em;
		border-radius: 0 4px 4px 0;
		background: #fff;
		animation: grow 0.8s calc(var(--i) * 0.12s) ease-out backwards;
	}
	/* What the goal was; the bar fills it */
	.track {
		position: absolute;
		height: 1em;
		border-radius: 0 4px 4px 0;
		background: rgb(255 255 255 / 0.2);
	}
	/* Where the goal was, for who went past it */
	.line {
		position: absolute;
		width: 3px;
		height: 1.5em;
		translate: -50%;
		background: var(--color-field);
	}
	i.gold {
		background: var(--color-gold);
	}
	.value {
		width: 6.5em;
		flex: none;
		text-align: left;
		white-space: nowrap;
	}

	.types {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15em), 1fr));
		gap: 1.6em 1.5em;
		margin-top: 3.5vh;
		font-size: clamp(1rem, min(1.9vw, 3.4vh), 2.3rem);
		text-align: left;
	}
	.types li {
		display: flex;
		align-items: center;
		gap: 0.7em;
		animation: appear 0.5s calc(var(--i) * 0.35s) backwards;
	}
	/* The titles were already there; only the faces are new, one after the other */
	.types .open {
		animation: none;
	}
	.open .face {
		animation: appear 0.4s calc(var(--i) * 0.15s) backwards;
	}
	.face {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.2em;
		height: 2.2em;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.14);
	}
	.types strong,
	.types small {
		display: block;
		line-height: 1.25;
	}
	.types strong {
		font-size: 1.2em;
	}
	.types small {
		font-size: 0.85em;
	}
	.alike {
		margin-top: 3.5vh;
	}

	.note {
		margin-top: 2vh;
		font-size: clamp(0.9rem, 1.5vw, 1.6rem);
	}

	.portrait {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 4vw;
		width: 100%;
		max-width: 1600px;
		height: 100%;
		text-align: left;
	}
	.portrait.alone {
		display: flex;
		justify-content: center;
		text-align: center;
	}
	figure {
		min-height: 0;
		max-height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1vh;
	}
	figure img {
		min-height: 0;
		max-width: 44vw;
		max-height: 64vh;
		border-radius: 0.75rem;
	}
	figcaption {
		max-width: 44vw;
		font-size: clamp(1rem, 1.7vw, 1.9rem);
		font-weight: 600;
		text-align: center;
	}
	.facts .lead {
		margin-top: 2vh;
	}
	.months {
		display: flex;
		gap: clamp(3px, 0.5vw, 10px);
		width: min(100%, 44rem);
		height: 20vh;
		margin-top: 2vh;
		pointer-events: auto;
	}
	.alone .months {
		margin-inline: auto;
	}
	.months span {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		text-align: center;
	}
	.months b {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: flex-end;
	}
	.months i {
		width: 100%;
		min-height: 2px;
		border-radius: 4px 4px 0 0;
		background: rgb(255 255 255 / 0.8);
		transform-origin: bottom;
		animation: rise 0.6s calc(var(--i) * 0.05s) ease-out backwards;
	}
	.months i.gold {
		background: var(--color-gold);
	}
	.months small {
		flex: none;
		font-size: clamp(0.75rem, 1.1vw, 1.2rem);
		text-transform: uppercase;
	}

	.end {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3vh;
	}
	.wall {
		min-height: 0;
		flex: 0 1 auto;
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		justify-content: center;
		gap: 0.5vmin;
		overflow: hidden;
	}
	.wall img {
		width: clamp(3.5rem, 15vmin, 11rem);
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 0.4rem;
		animation: appear 0.5s calc(var(--i) * 0.06s) backwards;
	}
	.big img {
		width: clamp(4.5rem, min(22vh, 13vw), 20rem);
	}
	.story {
		flex: none;
		max-width: 60ch;
		max-height: 18vh;
		overflow: hidden;
		font-size: clamp(1rem, 1.8vw, 2rem);
		white-space: pre-line;
	}
	.thanks {
		flex: none;
	}

	@media (orientation: portrait) {
		.types {
			gap: 0.9em;
			margin-top: 3vh;
		}
		.alike {
			margin-top: 3vh;
		}
		.big img {
			width: min(27vw, 15vh);
		}
		.portrait {
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: 2.5vh;
			text-align: center;
		}
		figure {
			flex: 0 1 auto;
		}
		figure img,
		figcaption {
			max-width: 88vw;
		}
		figure img {
			max-height: 34vh;
		}
		.facts {
			flex: none;
			width: 100%;
		}
		.months {
			height: 13vh;
			margin-inline: auto;
		}
		.chart li {
			flex-wrap: wrap;
			gap: 0 0.7em;
		}
		.chart .label {
			width: auto;
			flex: 1;
		}
		.chart .lane {
			flex: 1 0 100%;
			order: 2;
		}
		.value {
			width: auto;
		}
	}
	/* A phone on its side */
	@media (max-height: 500px) and (orientation: landscape) {
		.stage {
			gap: 0.25rem;
			padding-block: 0.4rem;
		}
		.tool {
			min-width: 2.5rem;
			min-height: 2.5rem;
			padding-block: 0;
		}
		.hero {
			font-size: 30vh;
		}
		.title {
			font-size: 1.5rem;
		}
		.lead {
			margin-top: 0.4rem;
			font-size: 1.05rem;
		}
		.chart ol {
			margin-top: 0.4rem;
			font-size: clamp(0.8rem, calc(30vh / var(--n)), 1.2rem);
		}
		.chart li {
			padding-block: 0.2em;
		}
		.types {
			gap: 0.5em 1em;
			margin-top: 0.5rem;
			font-size: 0.85rem;
		}
		.note {
			display: none;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@keyframes grow {
		from {
			width: 0;
		}
	}
	@keyframes rise {
		from {
			transform: scaleY(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.scene,
		.lane i,
		.months i,
		.types li,
		.open .face,
		.wall img {
			animation: none;
		}
	}
</style>
