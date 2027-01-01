<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { onMount, untrack } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { postStories } from '#lib/posts.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import { cumulative, highlights, raceAt } from '#lib/yearStory.ts';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import type { Film } from '#lib/server/film.ts';

	let { film }: { film: Film } = $props();

	/** A whole year in less than a minute */
	const DAYS_PER_SECOND = 7;

	const rows = $derived(cumulative(film.logs, film.people.length, film.days));
	const photos = $derived(highlights(film.photos, 7));

	let time = $state(0);
	let playing = $state(false);

	const race = $derived(raceAt(rows, time));
	const longest = $derived(Math.max(8, ...race.map((r) => r.value)));
	const done = $derived(time >= film.days);
	const date = $derived(new Date(film.year, 0, Math.min(film.days, Math.floor(time) + 1)));
	const current = $derived(photos.findLastIndex((p) => p.day <= time));
	// The next one is already there, hidden, so it does not appear half loaded
	const near = $derived(photos.slice(Math.max(0, current), current + 3).map((p) => ({ ...p, story: postStories(p.post, '')[0] })));

	onMount(() => {
		// Who prefers less movement gets the end, with the slider to look around
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) time = film.days;
		else playing = true;
	});

	$effect(() => {
		if (!playing) return;
		let last = performance.now();
		let frame = requestAnimationFrame(function step(now) {
			time = Math.min(film.days, untrack(() => time) + ((now - last) / 1000) * DAYS_PER_SECOND);
			last = now;
			if (time >= film.days) playing = false;
			else frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});

	function toggle() {
		if (done) time = 0;
		playing = !playing;
	}
</script>

<div class="race">
	<p class="date score">
		<span>{new Intl.DateTimeFormat(getDateLocale(), { month: 'long' }).format(date)}</span>
		<span class="day">{date.getDate()}</span>
	</p>

	<div class="track">
		<ol style="--n: {film.people.length}">
			{#each film.people as person, i}
				{const row = $derived(race[i])}
				<li style="--place: {row.place}" class={{ first: row.place === 0 && row.count > 0 }}>
					<span class="who"><span class="face"><Avatar name={person.name} emoji={person.emoji} size="1.5em" /></span><span class="truncate">{person.name}</span></span>
					<span class="lane"><i style="width: {(row.value / longest) * 100}%"></i><b class="score">{row.count}</b></span>
				</li>
			{/each}
		</ol>
		{#if photos.length > 0}
			<div class="photos" aria-hidden="true">
				{#each near as p, i (p.post.id)}
					<figure class={{ on: i === 0 && current >= 0 }}>
						<img src={p.story.small} alt="" />
						<figcaption class="truncate">{p.story.person.name} · {#if p.story.icon}<ActivityIcon {...p.story.icon} />{/if} {p.story.what}</figcaption>
					</figure>
				{/each}
			</div>
		{/if}
	</div>

	<div class="controls">
		<button type="button" onclick={toggle} class="play" aria-label={playing ? L('Pauze', 'Pause') : done ? L('Speel opnieuw', 'Play again') : L('Afspelen', 'Play')}>
			{#if playing}<Pause size={22} aria-hidden="true" />{:else}<Play size={22} aria-hidden="true" />{/if}
		</button>
		<input
			type="range"
			min="0"
			max={film.days}
			step="1"
			value={Math.floor(time)}
			oninput={(e) => ((playing = false), (time = Number(e.currentTarget.value)))}
			aria-label={L('Dag van het jaar', 'Day of the year')}
			aria-valuetext={date.toLocaleDateString(getDateLocale(), { day: 'numeric', month: 'long' })}
		/>
	</div>
</div>

<style>
	.race {
		display: flex;
		flex-direction: column;
		gap: 2vh;
		width: 100%;
		max-width: 1700px;
		height: 100%;
	}
	.date {
		display: flex;
		align-items: baseline;
		gap: 0.3em;
		font-size: clamp(2rem, min(7vw, 10vh), 7rem);
		text-align: left;
	}
	.date > :first-child::first-letter {
		text-transform: uppercase;
	}
	.day {
		opacity: 0.75;
	}
	.track {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 3vw;
	}
	ol {
		position: relative;
		container-type: size;
	}
	li {
		position: absolute;
		inset-inline: 0;
		top: 0;
		height: calc(100% / var(--n));
		display: flex;
		align-items: center;
		gap: 0.6em;
		font-size: clamp(1rem, min(calc(42cqh / var(--n)), 4.2cqw), 3rem);
		transform: translateY(calc(var(--place) * 100%));
		transition: transform 0.45s ease-in-out;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.4em;
		width: 7.2em;
		flex: none;
		font-weight: 700;
		text-align: left;
	}
	.face {
		width: 1.6em;
		flex: none;
		text-align: center;
	}
	.lane {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding-right: 2.6em;
	}
	.lane i {
		flex: none;
		height: min(1.15em, 60cqh / var(--n));
		border-radius: 0 4px 4px 0;
		background: #fff;
	}
	.first .lane i {
		background: var(--color-gold);
	}
	.photos {
		position: relative;
		height: 100%;
		width: min(26vw, 46vh);
	}
	figure {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.5rem;
		opacity: 0;
		transition: opacity 0.35s;
	}
	figure.on {
		opacity: 1;
	}
	figure img {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 0.75rem;
	}
	figcaption {
		font-size: clamp(0.9rem, 1.5vw, 1.6rem);
		font-weight: 600;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 1rem;
		pointer-events: auto;
	}
	.play {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		border: 2px solid rgb(255 255 255 / 0.5);
		border-radius: 50%;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 2.75rem;
		background: transparent;
		accent-color: #fff;
		color-scheme: dark;
	}
	@media (max-height: 500px) and (orientation: landscape) {
		.race {
			gap: 0.25rem;
		}
		.date {
			font-size: 1.5rem;
			margin-top: -2.6rem;
			padding-left: 4rem;
		}
		li {
			font-size: clamp(0.8rem, calc(55cqh / var(--n)), 1.2rem);
		}
		.photos {
			width: 32vh;
		}
		.play {
			width: 2.5rem;
			height: 2.5rem;
		}
		input {
			height: 2.5rem;
		}
	}
	@media (orientation: portrait) {
		.track {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: minmax(0, 1fr) auto;
			justify-items: center;
		}
		ol {
			width: 100%;
			height: 100%;
		}
		.photos {
			width: min(44vw, 26vh);
			height: calc(min(44vw, 26vh) + 2.2rem);
		}
		figcaption {
			text-align: center;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		li,
		figure {
			transition: none;
		}
	}
</style>
