<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import type { HistoricalSeason } from '#lib/server/db/index.ts';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { getMedal } from '#lib/ranking.ts';
	import { isCake } from '#lib/metrics.ts';
	import { num, unit } from '#lib/components/person/text.ts';
	import Tally from '#lib/components/Tally.svelte';

	let { season }: { season: HistoricalSeason } = $props();

	const winners = $derived(season.results.filter((r) => r.rank === 1 && r.score !== null));
	const others = $derived(season.results.filter((r) => !winners.includes(r)));
	const best = $derived(winners[0]?.score || 1);
	const total = $derived(season.results.reduce((sum, r) => sum + (r.score ?? 0), 0));
	const tone = $derived(isCake(season.metric) ? 'bg-cake' : 'bg-solid');

	// Seasons from before the app have a final score only, no stats to open
	const tracked = $derived(page.data.seasonSwitch?.seasons.find((s: { year: number }) => s.year === season.year));

	// The statistics are for managers; the others get the standings, with the album and the film of that year
	const isManager = $derived(!!page.data.me?.isManager);

	let opening = $state(false);
	let failed = $state(false);

	async function openStats() {
		opening = true;
		failed = false;
		try {
			const res = await callApi('view-season', 'POST', { seasonId: tracked.id });
			if (!res.ok) throw new Error();
			// Full load: several pages keep season data in local state
			location.href = isManager ? resolve('stats') : resolve('stand');
		} catch {
			failed = true;
			opening = false;
		}
	}
</script>

{#each winners as winner}
	<div class="rounded-lg bg-gold-50 p-4">
		<div class="flex items-center gap-3">
			<span class="text-3xl"><Avatar name={winner.person_name} emoji={winner.person_emoji} size="1.6em" /></span>
			<div class="min-w-0 flex-1">
				<p class="text-xl font-bold text-gray-900">{winner.person_name}</p>
				<p class="text-sm text-gray-700">🥇 {L('Winnaar', 'Winner')}</p>
			</div>
			<p class="text-right">
				<span class="score block text-4xl text-gray-900">{num(winner.score!)}</span>
				<span class="text-sm text-gray-700">{unit(season.metric, winner.score)}</span>
			</p>
		</div>
		<Tally count={winner.score!} size={16} class="mt-3 {isCake(season.metric) ? 'text-berry-600' : 'text-brand-600'}" />
	</div>
{/each}

<ol class="mt-2">
	{#each others as result}
		<li class="grid grid-cols-[2rem_7rem_1fr_3rem] items-center gap-2 py-2">
			<span class="text-center text-gray-600">{result.score === null ? '' : getMedal(result.rank) || result.rank}</span>
			<span class="truncate font-medium text-gray-900"><Avatar name={result.person_name} emoji={result.person_emoji} /> {result.person_name}</span>
			{#if result.score === null}
				<span class="col-span-2 text-right text-sm text-gray-600">{L('Niet bijgehouden', 'Not recorded')}</span>
			{:else}
				<span class="block h-3 rounded-sm bg-gray-100">
					<span class="block h-full rounded-sm {tone}" style="width: {(result.score / best) * 100}%"></span>
				</span>
				<span class="text-right font-bold text-gray-900">{num(result.score)}</span>
			{/if}
		</li>
	{/each}
</ol>

<div class="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3">
	<p class="text-sm text-gray-700">
		{L('Samen', 'Together')} <strong class="text-gray-900">{num(total)}</strong>
		{unit(season.metric, total)}
	</p>
	{#if tracked}
		<button type="button" class="btn btn-quiet" onclick={openStats} disabled={opening}>
			{isManager ? L('Alle cijfers van', 'All stats of') : L('Terug naar', 'Go back to')} {season.year}
		</button>
	{/if}
</div>
{#if failed}
	<p role="alert" class="mt-2 text-sm text-danger-700">
		{L('Het seizoen kon niet worden geopend. Controleer je verbinding en probeer het opnieuw.', 'Could not open this season. Check your connection and try again.')}
	</p>
{/if}
