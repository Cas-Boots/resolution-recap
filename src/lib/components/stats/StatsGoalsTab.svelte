<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { resolve } from '$app/paths';
	import { daysInYear, seasonDayOfYear } from '#lib/seasonRules.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { isCake } from '#lib/metrics.ts';
	import ProgressChart from './ProgressChart.svelte';
	import { joinNames, metricLabel, parseDate, rankPeople, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	const year = $derived(data.season.year);
	const yearShare = $derived(seasonDayOfYear(year, parseDate(data.today)) / daysInYear(year));

	const groups = $derived(
		data.metrics
			.map((metric) => {
				const rows = rankPeople(data.stats, metric.id)
					.map((person) => {
						const target = data.goals.find((g) => g.person_id === person.id && g.metric_id === metric.id)?.target ?? 0;
						return { ...person, target, percent: target ? Math.round((person.count / target) * 100) : 0 };
					})
					.sort((a, b) => b.percent - a.percent || b.count - a.count);
				const withGoal = rows.filter((r) => r.target > 0);
				return {
					metric,
					rows: withGoal,
					without: rows.filter((r) => !r.target),
					reached: withGoal.filter((r) => r.count >= r.target).length,
					// Bars run past the goal line for people who did more than they promised
					scale: Math.max(100, ...withGoal.map((r) => r.percent))
				};
			})
			.filter((g) => g.rows.length > 0)
	);

	function status(count: number, target: number): { text: string; behind: boolean } {
		const diff = count - target;
		if (diff >= 0) {
			return { behind: false, text: diff === 0 ? L('Precies gehaald', 'Exactly reached') : L(`Gehaald, ${diff} extra`, `Reached, ${diff} extra`) };
		}
		if (finished) return { behind: true, text: L(`${-diff} te weinig`, `${-diff} short`) };
		const behind = Math.round(target * yearShare) - count;
		if (behind <= 0) return { behind: false, text: L(`Op schema, nog ${-diff}`, `On schedule, ${-diff} to go`) };
		return { behind: true, text: L(`${behind} achter op schema, nog ${-diff}`, `${behind} behind schedule, ${-diff} to go`) };
	}

	const hasEntries = $derived(data.stats.some((s) => s.count > 0));
</script>

{#if groups.length === 0}
	<section class="card p-6">
		<h2 class="text-xl font-bold">{L('Nog geen doelen', 'No goals yet')}</h2>
		<p class="mt-1 max-w-prose text-gray-600">
			{L('Stel in hoe vaak iedereen dit jaar wil sporten. Daarna zie je hier wie op schema ligt.', 'Set how often each person wants to work out this year. This page then shows who is on schedule.')}
		</p>
		<a href={resolve('admin/people')} class="btn btn-solid mt-5">{L('Doelen instellen', 'Set goals')}</a>
	</section>
{/if}

{#each groups as { metric, rows, without, reached, scale } (metric.id)}
	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold"><ActivityIcon {metric} /> {metricLabel(metric)}</h2>
		<p class="text-gray-600">
			{#if finished}
				{L(
					`${reached} van de ${rows.length} ${reached === 1 ? 'haalde' : 'haalden'} het doel.`,
					`${reached} of ${rows.length} reached the goal.`
				)}
				{#if scale > 100}{L('Het streepje is het doel.', 'The mark is the goal.')}{/if}
			{:else}
				{L('Het streepje laat zien waar je vandaag moet staan.', 'The mark shows where you should be today.')}
			{/if}
		</p>

		<ul class="mt-3 divide-y">
			{#each rows as row (row.id)}
				{const { text, behind } = $derived(status(row.count, row.target))}
				<li>
					<a href={resolve(`person/${row.id}`)} class="block py-3">
						<span class="flex items-baseline justify-between gap-3">
							<span class="min-w-0 truncate font-semibold"><Avatar name={row.name} emoji={row.emoji} /> {row.name}</span>
							<span class="whitespace-nowrap text-gray-600">
								<span class="score text-xl text-gray-900">{row.count}</span>
								{L('van', 'of')} {row.target}
							</span>
						</span>
						<span class="relative my-2 block h-3 rounded-r bg-gray-100">
							<span
								class="block h-full rounded-r {behind ? 'bg-alert' : isCake(metric.name) ? 'bg-cake' : 'bg-solid'}"
								style:width="{(row.percent / scale) * 100}%"
							></span>
							{#if !finished}
								<span class="absolute -inset-y-1 w-0.5 bg-gray-900" style:left="{((yearShare * 100) / scale) * 100}%"></span>
							{:else if scale > 100}
								<span class="absolute -inset-y-1 w-0.5 bg-gray-900" style:left="{10000 / scale}%"></span>
							{/if}
						</span>
						<span class="flex justify-between gap-3 text-sm">
							<span class={behind ? 'font-semibold text-danger-700' : 'text-gray-700'}>{text}</span>
							<span class="text-gray-600">{row.percent}%</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
		{#if without.length > 0}
			<p class="mt-2 border-t pt-3 text-gray-600">
				{finished ? L('Geen doel:', 'No goal:') : L('Nog geen doel:', 'No goal yet:')}
				{joinNames(without.map((p) => p.name))}
			</p>
		{/if}
		{#if !finished}
			<a href={resolve('admin/people')} class="btn btn-quiet mt-3 print:hidden">{L('Doelen aanpassen', 'Edit goals')}</a>
		{/if}
	</section>
{/each}

{#if hasEntries}
	<ProgressChart {data} {finished} />
{/if}
