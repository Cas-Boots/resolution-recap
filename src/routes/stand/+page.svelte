<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import History from '@lucide/svelte/icons/history';
	import Medal from '@lucide/svelte/icons/medal';
	import Film from '@lucide/svelte/icons/film';
	import YearForecast from '#lib/components/YearForecast.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { aheadOfPlan, BOARDS, neededPerWeek, rankBy, type Board } from '#lib/standings.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let board = $state<Board>('goal');
	const ranked = $derived(rankBy(data.rows, board));
	const me = $derived(ranked.find((r) => r.own));
	const top = $derived(Math.max(1, ...ranked.map((r) => r.score)));
	const together = $derived(data.rows.reduce((sum, r) => sum + r.sport, 0));

	const names = $derived<Record<Board, string>>({
		goal: L('Eigen doel', 'Own goal'),
		week: L('Deze week', 'This week'),
		total: L('Heel het jaar', 'Whole year'),
		cake: L('Taart', 'Cake')
	});
	/** A finished year has no "this week" */
	const boards = $derived(BOARDS.filter((b) => b !== 'week' || !data.finished));
	const explained = $derived<Record<Board, string>>(data.finished ? {
		goal: L('Wie kwam het verst met het eigen doel?', 'Who got furthest with their own goal?'),
		week: '',
		total: L(`Wie sportte in ${data.year} het vaakst?`, `Who worked out most in ${data.year}?`),
		cake: L('Wie at de meeste taart?', 'Who had the most cake?')
	} : {
		goal: L('Wie is het verst met het eigen doel?', 'Who is furthest with their own goal?'),
		week: L('Elke maandag begint iedereen weer op nul.', 'Every Monday everybody starts at zero again.'),
		total: L('Wie heeft dit jaar het vaakst gesport?', 'Who worked out most this year?'),
		cake: L('Wie at de meeste taart?', 'Who had the most cake?')
	});
	/** In January everybody is at 1%, so show a decimal there. Rounded down: 100% means reached. */
	function value({ score }: { score: number }): string {
		if (board !== 'goal') return String(score);
		const shown = score > 0 && score < 10 ? Math.floor(score * 10) / 10 : Math.floor(score);
		return `${shown.toLocaleString(getDateLocale())}%`;
	}

	/** About yourself: what you can do next, never just how far behind you are */
	const nextStep = $derived.by(() => {
		// Nothing left to do in a year that is over
		if (!me || !data.year || data.finished) return '';
		if (board === 'goal') {
			if (!me.goal) return L('Je hebt nog geen doel. Kies er een bij Loggen.', 'You have no goal yet. Choose one under Log.');
			const pace = neededPerWeek(me, data.year);
			if (pace === null) return me.sport >= me.goal ? L('Je doel is gehaald!', 'You reached your goal!') : '';
			const perWeek = (pace: number) => pace.toLocaleString(getDateLocale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
			const ahead = aheadOfPlan(me, data.year);
			const start = ahead > 0 ? L(`Je ligt ${ahead} voor op schema. `, `You are ${ahead} ahead of schedule. `) : '';
			const chance = Math.min(99, Math.round((data.own?.chance ?? 0) * 100));
			if (chance >= 90) return start + L(`De kans dat je je doel haalt is ${chance}%. Ga zo door!`, `Your chance to reach your goal is ${chance}%. Keep it up!`);
			// A small chance only discourages; what it takes is still worth knowing
			if (chance >= 20) return start + L(`De kans dat je je doel haalt is ${chance}%. Ga je vanaf nu ${perWeek(data.own!.perWeek)} keer per week, dan wordt dat 90%.`, `Your chance to reach your goal is ${chance}%. Go ${perWeek(data.own!.perWeek)} times a week from now on and it becomes 90%.`);
			return start + L(`Met ${perWeek(pace)} keer per week haal je het.`, `With ${perWeek(pace)} times a week you make it.`);
		}
		const above = ranked.filter((r) => r.score > me.score).at(-1);
		if (!above) return me.score > 0 ? (ranked.filter((r) => r.score === me.score).length > 1 ? L('Je staat samen bovenaan.', 'You share first place.') : L('Je staat bovenaan.', 'You are in first place.')) : '';
		const gap = above.score - me.score;
		return L(`Nog ${gap} keer en je staat gelijk met ${above.name}.`, `${gap} more and you draw level with ${above.name}.`);
	});

	const groupLine = $derived.by(() => {
		if (data.lastYear === null || !data.year) return '';
		const gap = together - data.lastYear;
		const year = data.year - 1;
		if (data.finished) return gap === 0 ? L(`Evenveel als in ${year}.`, `The same as in ${year}.`) : gap > 0 ? L(`${gap} meer dan in ${year}.`, `${gap} more than in ${year}.`) : L(`In ${year} waren het er ${data.lastYear}.`, `In ${year} it was ${data.lastYear}.`);
		if (gap === 0) return L(`Evenveel als op deze dag in ${year}.`, `The same as on this day in ${year}.`);
		return gap > 0 ? L(`${gap} meer dan op deze dag in ${year}.`, `${gap} more than on this day in ${year}.`) : L(`Op deze dag in ${year} waren het er ${data.lastYear}.`, `On this day in ${year} it was ${data.lastYear}.`);
	});
</script>

<PageHeader title={data.year ? L(`Stand ${data.year}`, `Standings ${data.year}`) : L('Stand', 'Standings')}>
	{#if data.year}
		<p class="mt-3 flex items-center gap-x-3">
			<span class="score text-5xl">{together}</span>
			<span class="leading-snug"><strong class="block">{L('keer gesport met zijn allen.', together === 1 ? 'workout, all together.' : 'workouts, all together.')}</strong>{groupLine}</span>
		</p>
	{/if}
</PageHeader>

{#if data.film}
	<a href={resolve('film')} class="card mx-auto mb-4 flex max-w-lg items-center gap-3 p-4 font-bold"><Film size={24} aria-hidden="true" />{L(`Bekijk de film van ${data.film}`, `Watch the film of ${data.film}`)}</a>
{/if}
{#if !data.year}
	<p class="card p-6">{L('Er is nog geen seizoen.', 'There is no season yet.')}</p>
{:else}
	<div class="mx-auto max-w-lg space-y-4">
		<div class="grid gap-2 {data.finished ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}" role="group" aria-label={L('Welke stand?', 'Which standings?')}>
			{#each boards as b}
				<button type="button" class="chip justify-center" aria-pressed={board === b} onclick={() => (board = b)}>{names[b]}</button>
			{/each}
		</div>

		<section class="card overflow-hidden" aria-labelledby="board">
			<div class="px-4 pb-3 pt-4">
				<h2 id="board" class="text-xl font-extrabold">{explained[board]}</h2>
				{#if nextStep}<p class="mt-1 text-gray-700">{nextStep}</p>{/if}
			</div>
			<ol>
				{#each ranked as row (row.name)}
					{const first = $derived(row.rank === 1)}
					<li class="border-t {row.own ? 'bg-brand-50' : ''}">
						<a href={resolve(`album?person=${encodeURIComponent(row.name)}`)} class="flex items-center gap-3 px-4 py-3">
							<span class={['place score', { first }]}>
								{#if row.rank}<span class="sr-only">{L('Plaats', 'Place')}</span>{row.rank}{:else}<span aria-hidden="true">–</span><span class="sr-only">{L('Nog geen plaats', 'No place yet')}</span>{/if}
							</span>
							<span class="text-3xl leading-none"><Avatar name={row.name} emoji={row.emoji} size="2.5rem" /></span>
							<span class="min-w-0 flex-1">
								<span class="flex items-baseline justify-between gap-2">
									<span class="truncate font-bold">{row.name}{row.own ? L(' (jij)', ' (you)') : ''}</span>
									<span class="score text-xl">{value(row)}</span>
								</span>
								<span class="bar" aria-hidden="true"><i class={{ cake: board === 'cake' }} style="width: {Math.min(100, board === 'goal' ? row.score : (row.score / top) * 100)}%"></i></span>
								{#if board === 'goal'}<span class="block text-sm text-gray-600">{row.goal ? L(`${row.sport} van de ${row.goal} keer`, `${row.sport} of ${row.goal} times`) : data.finished ? L('Geen doel gekozen', 'No goal chosen') : L('Nog geen doel gekozen', 'No goal chosen yet')}</span>{/if}
							</span>
						</a>
					</li>
				{/each}
			</ol>
		</section>
		<p class="px-1 text-gray-600">{L('Tik op iemand om de foto’s te zien.', 'Tap somebody to see their photos.')}</p>
		<a href={resolve('achievements')} class="card flex items-center gap-3 p-4">
			<Medal size={24} aria-hidden="true" class="shrink-0" />
			<span><strong class="block">{L('Prestaties', 'Achievements')}</strong>{data.finished ? L('Wie haalde wat?', 'Who earned what?') : L('Wat heb jij al, en wat kun je nog halen?', 'What do you have, and what can you still earn?')}</span>
		</a>
		{#if data.own}<YearForecast forecast={data.own} />{/if}
		{#if data.earlier.length > 0}
			<a href={resolve('history')} class="card flex items-center gap-3 p-4">
				<History size={24} aria-hidden="true" />
				<span><strong class="block">{L('Eerdere jaren', 'Earlier years')}</strong>{L('De uitslagen van', 'The results of')} {new Intl.ListFormat(getDateLocale()).format(data.earlier.map(String))}</span>
			</a>
		{/if}
	</div>
{/if}

<style>
	.place {
		display: grid;
		flex: none;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		font-size: 1.1rem;
	}
	.first {
		background: var(--color-gold);
		color: var(--color-gold-ink);
	}
	.bar {
		display: block;
		height: 0.5rem;
		margin-block: 0.3rem;
		overflow: hidden;
		border-radius: 0.25rem;
		background: var(--color-gray-200);
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--color-solid);
		transition: width 0.3s;
	}
	.bar .cake {
		background: var(--color-cake);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar i {
			transition: none;
		}
	}
</style>
