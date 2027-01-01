<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import type { HistoricalSeason } from '#lib/server/db/index.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { isCake } from '#lib/metrics.ts';
	import { getMedal } from '#lib/ranking.ts';
	import { num } from '#lib/components/person/text.ts';

	let { seasons }: { seasons: HistoricalSeason[] } = $props();

	// The 2025 results say Bas, the other seasons Bastiaan
	const shortName = (name: string) => (name === 'Bastiaan' ? 'Bas' : name);

	const columns = $derived(
		[...seasons]
			.sort((a, b) => a.year - b.year)
			.map((season) => ({ ...season, results: season.results.filter((r) => r.score !== null).map((r) => ({ ...r, person_name: shortName(r.person_name) })) }))
	);
	const rowCount = $derived(Math.max(0, ...columns.map((c) => c.results.length)));

	let selected = $state<string | null>(null);

	// One line per pair of seasons in a row that someone took part in
	const lines = $derived(
		columns.slice(1).flatMap((column, i) =>
			column.results.flatMap((result, row) => {
				const before = columns[i].results.findIndex((r) => r.person_name === result.person_name);
				return before < 0 ? [] : [{ name: result.person_name, x: i, from: before, to: row }];
			})
		)
	);
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold text-gray-900">{L('Wie klom en wie zakte?', 'Who climbed and who dropped?')}</h2>
	<p class="text-sm text-gray-700">{L('Elke kolom is een eindstand. Tik op iemand om die te volgen.', 'Each column is a final ranking. Tap someone to follow them.')}</p>

	<div class="-mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
		<table class="w-full border-separate" style="min-width: {columns.length * 6.5}rem; border-spacing: 0; table-layout: fixed">
			<thead>
				<tr>
					{#each columns as column}
						<th scope="col" class="pb-2 text-center">
							<span class="score block text-lg text-gray-900">{column.year}</span>
							<span class="text-xs font-normal text-gray-600"><ActivityIcon metric={{ name: column.metric, emoji: column.metric_emoji }} /> {translateMetric(column.metric, getLocale())}</span>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody class="relative">
				{#each Array(rowCount) as _, row}
					<tr>
						{#each columns as column, col}
							{const result = $derived(column.results[row])}
							<td class="relative h-16 px-4 sm:px-14">
								<!-- Lines fill the gap between this cell and the next -->
								{#each lines.filter((l) => l.x === col && l.from === row) as line}
									<svg class="pointer-events-none absolute -right-4 top-1/2 w-8 overflow-visible sm:-right-14 sm:w-28" height="1" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
										<line
											x1="0" y1="0" x2="1" y2={(line.to - line.from) * 64}
											vector-effect="non-scaling-stroke"
											stroke-width={selected === line.name ? 4 : 2}
											class={selected === line.name ? 'stroke-brand-500' : 'stroke-gray-400'}
										/>
									</svg>
								{/each}
								{#if result}
									<button
										type="button"
										aria-pressed={selected === result.person_name}
										onclick={() => (selected = selected === result.person_name ? null : result.person_name)}
										class="relative z-10 flex h-12 w-full flex-col items-center justify-center rounded-lg px-1 leading-tight
											{selected === result.person_name ? 'bg-solid text-white' : result.rank === 1 ? 'bg-gold-100 text-gray-900' : 'bg-gray-100 text-gray-900'}"
									>
										<span class="max-w-full truncate text-sm"><Avatar name={result.person_name} emoji={result.person_emoji} /> {result.person_name}</span>
										<span class="font-bold">
											{getMedal(result.rank)}
											{num(result.score!)}<span class="sr-only">, {L('plek', 'place')} {result.rank}{isCake(column.metric) ? `, ${L('taart', 'cake')}` : ''}</span>
										</span>
									</button>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>
