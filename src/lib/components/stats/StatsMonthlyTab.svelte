<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { isCake } from '#lib/metrics.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import MetricChips from './MetricChips.svelte';
	import { heatClass, metricLabel, monthName, rankPeople, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	let metricId = $state(data.metrics[0].id);
	const metric = $derived(data.metrics.find((m) => m.id === metricId) ?? data.metrics[0]);

	// Highest total first, so the table reads like the ranking
	const people = $derived(rankPeople(data.stats, metric.id));
	const monthCount = $derived(finished ? 12 : Number(data.today.slice(5, 7)));

	const rows = $derived(
		Array.from({ length: monthCount }, (_, month) => {
			const key = `${data.season.year}-${String(month + 1).padStart(2, '0')}`;
			const counts = people.map(
				(p) => data.monthlyStats.find((s) => s.month === key && s.person_id === p.id && s.metric_id === metric.id)?.count ?? 0
			);
			return { month, counts, total: counts.reduce((a, b) => a + b, 0) };
		})
	);
	const maxCell = $derived(Math.max(1, ...rows.flatMap((r) => r.counts)));
	const maxTotal = $derived(Math.max(1, ...rows.map((r) => r.total)));
	const best = $derived(rows.filter((r) => r.total === maxTotal));
</script>

<MetricChips metrics={data.metrics} bind:selected={metricId} />

<section class="card p-4 sm:p-6">
	<h2 class="text-lg font-bold"><ActivityIcon {metric} /> {metricLabel(metric)} {L('per maand', 'by month')}</h2>
	{#if best.length === 1 && monthCount > 1}
		<p class="text-gray-600">
			{L(
				`${monthName(best[0].month)} was de drukste maand: samen ${maxTotal} keer.`,
				`${monthName(best[0].month)} was the busiest month: ${maxTotal} in total.`
			).replace(/^./, (c) => c.toUpperCase())}
		</p>
	{/if}

	<div class="mt-4 -mx-2 overflow-x-auto sm:mx-0">
		<table class="w-full table-fixed border-separate border-spacing-0.5 text-center">
			<thead>
				<tr class="text-xs sm:text-sm">
					<th class="w-9 sm:w-24"><span class="sr-only">{L('Maand', 'Month')}</span></th>
					{#each people as person (person.id)}
						<th scope="col" class="min-w-10 overflow-hidden pb-1 font-semibold">
							<span class="block text-xl leading-tight"><Avatar name={person.name} emoji={person.emoji} /></span>
							<span class="block truncate [font-stretch:80%] sm:[font-stretch:100%]">{person.name}</span>
						</th>
					{/each}
					<th scope="col" class="hidden w-52 pb-1 pl-3 text-left align-bottom font-semibold sm:table-cell">{L('Samen', 'Together')}</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.month)}
					<tr>
						<th scope="row" class="text-left text-sm font-medium text-gray-700">
							<span class="sm:hidden">{monthName(row.month, 'short')}</span>
							<span class="hidden sm:inline">{monthName(row.month)}</span>
						</th>
						{#each row.counts as count, i (people[i].id)}
							<td class="h-10 rounded {heatClass(count, maxCell, metric.name)} {count ? 'font-semibold' : ''}">{count}</td>
						{/each}
						<td class="hidden pl-3 sm:table-cell">
							<span class="flex items-center gap-2">
								<span class="h-3 rounded-r {isCake(metric.name) ? 'bg-cake' : 'bg-solid'}" style:width="{(row.total / maxTotal) * 75}%"></span>
								<span class="text-sm font-semibold">{row.total}</span>
							</span>
						</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<th scope="row" class="pt-2 text-left text-sm font-medium text-gray-700">
						<span class="sm:hidden">{L('tot.', 'all')}</span><span class="hidden sm:inline">{L('totaal', 'total')}</span>
					</th>
					{#each people as person (person.id)}<td class="score pt-2 text-lg">{person.count}</td>{/each}
					<td class="hidden pt-2 pl-3 text-left font-bold sm:table-cell">{rows.reduce((sum, r) => sum + r.total, 0)}</td>
				</tr>
			</tfoot>
		</table>
	</div>
</section>
