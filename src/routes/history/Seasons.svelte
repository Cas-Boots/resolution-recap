<script lang="ts">
	import type { HistoricalSeason } from '#lib/server/db/index.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { num } from '#lib/components/person/text.ts';
	import SeasonResult from './SeasonResult.svelte';

	let { seasons }: { seasons: HistoricalSeason[] } = $props();

	const latest = $derived(seasons[0]);
	const earlier = $derived(seasons.slice(1));

	function story(season: HistoricalSeason): string {
		if (season.year === 2024) return L('Het eerste seizoen: wie eet de meeste taart?', 'The very first season: who eats the most cake?');
		if (season.year === 2025) return L('Het eerste jaar waarin we sporten telden.', 'The first year we counted workouts.');
		return L('Het hele jaar bijgehouden in deze app.', 'Logged in this app all year.');
	}
</script>

<div class="space-y-4">
	<section class="card p-4 sm:p-5">
		<h2 class="text-2xl font-extrabold text-gray-900">{latest.year}</h2>
		<p class="mb-4 text-gray-700">{story(latest)}</p>
		<SeasonResult season={latest} />
	</section>

	{#if earlier.length > 0}
		<section class="card divide-y divide-gray-200">
			<h2 class="px-4 py-3 text-lg font-bold text-gray-900 sm:px-5">{L('Eerdere seizoenen', 'Earlier seasons')}</h2>
			{#each earlier as season (season.year)}
				{const winner = $derived(season.results[0])}
				<details class="group">
					<summary class="flex min-h-16 list-none items-center gap-3 px-4 py-2 hover:bg-gray-50 sm:px-5 [&::-webkit-details-marker]:hidden">
						<span class="min-w-0 flex-1">
							<span class="score block text-lg text-gray-900">{season.year}</span>
							<span class="text-sm text-gray-600">{translateMetric(season.metric, getLocale())}</span>
						</span>
						{#if winner}
							<span class="text-right text-gray-900">🥇 {winner.person_name}{#if winner.score !== null}, <strong>{num(winner.score)}</strong>{/if}</span>
						{/if}
						<ChevronDown size={20} class="shrink-0 text-gray-500 group-open:rotate-180" aria-hidden="true" />
					</summary>
					<div class="px-4 pb-4 sm:px-5">
						<p class="mb-3 text-gray-700">{story(season)}</p>
						<SeasonResult {season} />
					</div>
				</details>
			{/each}
		</section>
	{/if}
</div>
