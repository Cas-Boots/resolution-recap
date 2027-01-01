<script lang="ts">
	import { formatDay } from '#lib/dates.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import { perDay } from '#lib/yearStory.ts';
	import type { Film } from '#lib/server/film.ts';

	let { film }: { film: Film } = $props();

	const counts = $derived(perDay(film.logs, film.days));
	const most = $derived(Math.max(1, ...counts));
	const busiest = $derived(counts.indexOf(most));
	const quiet = $derived(counts.filter((n) => n === 0).length);
	const dateOf = (day: number) => new Date(film.year, 0, day + 1);
	const long = (day: number) => formatDay(dateOf(day), getDateLocale(), { day: 'numeric', month: 'long' });

	// A row per month fits a phone as well as a big screen
	const months = $derived(
		Array.from({ length: 12 }, (_, month) => ({
			name: formatDay(new Date(film.year, month, 1), getDateLocale(), { month: 'short' }).replace('.', ''),
			days: counts.map((count, day) => ({ count, day })).filter(({ day }) => dateOf(day).getMonth() === month)
		})).filter((m) => m.days.length > 0)
	);

	let picked = $state<number | null>(null);
	const told = $derived(picked ?? busiest);
	const times = (n: number) => (n === 0 ? L('niemand sportte', 'nobody worked out') : L(`${n} keer gesport`, n === 1 ? '1 workout' : `${n} workouts`));
	/** Light is a lot. Never fully dark, so an empty day is still a day. */
	const shade = (count: number) => (count === 0 ? 0.1 : 0.28 + 0.72 * (count / most));
</script>

<div class="year">
	<h2 class="score">{quiet === 0 ? L('Er was elke dag iemand aan het sporten', 'Somebody worked out every single day') : L(`Op ${film.days - quiet} van de ${film.days} dagen sportte er iemand`, `Somebody worked out on ${film.days - quiet} of ${film.days} days`)}</h2>
	<p class="told" aria-live="polite">{picked === null ? L('Drukste dag: ', 'Busiest day: ') : ''}<strong>{long(told)}</strong>, {times(counts[told])}</p>
	<div class="grid" role="img" aria-label={L(`Per dag hoe vaak er gesport is. Drukste dag: ${long(busiest)}, ${times(most)}.`, `How often we worked out per day. Busiest day: ${long(busiest)}, ${times(most)}.`)} onpointerleave={() => (picked = null)}>
		{#each months as month}
			<span class="month">{month.name}</span>
			{#each { length: 31 } as _, i}
				{const d = $derived(month.days[i])}
				{#if d}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<span class={['cell', { top: d.day === busiest, picked: d.day === picked }]} style="--shade: {shade(d.count)}" onpointerenter={() => (picked = d.day)} onpointerdown={() => (picked = d.day)}></span>
				{:else}<span></span>{/if}
			{/each}
		{/each}
	</div>
	<p class="legend" aria-hidden="true">0 {#each [0, 0.25, 0.5, 0.75, 1] as part}<i style="--shade: {shade(part * most)}"></i>{/each} {most}</p>
</div>

<style>
	.year {
		width: 100%;
		max-width: 1500px;
	}
	h2 {
		font-size: clamp(1.6rem, min(4.4vw, 7vh), 4.5rem);
		line-height: 1.1;
	}
	.told {
		margin: 1.5vh 0 2.5vh;
		font-size: clamp(1.1rem, min(2.4vw, 3.8vh), 2.5rem);
	}
	.grid {
		display: grid;
		grid-template-columns: auto repeat(31, minmax(0, 1fr));
		gap: clamp(2px, 0.25vw, 5px);
		width: min(100%, 118vh);
		margin-inline: auto;
		pointer-events: auto;
		touch-action: none;
	}
	.month {
		padding-right: 0.5em;
		align-self: center;
		font-size: clamp(0.75rem, min(1.4vw, 2.4vh), 1.5rem);
		font-weight: 600;
		line-height: 1;
		text-align: left;
	}
	.cell,
	.legend i {
		aspect-ratio: 1;
		border-radius: 20%;
		background: rgb(255 255 255 / var(--shade));
	}
	.top {
		background: var(--color-gold);
	}
	.picked {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	.legend {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		margin-top: 2vh;
		font-weight: 600;
	}
	.legend i {
		width: 1rem;
	}
	@media (max-height: 500px) and (orientation: landscape) {
		h2 {
			font-size: 1.2rem;
		}
		.told {
			margin: 0 0 0.4rem;
			font-size: 1rem;
		}
		.grid {
			width: min(100%, 100vh);
			gap: 1px;
		}
		.month {
			font-size: 0.55rem;
		}
		.legend {
			display: none;
		}
	}
</style>
