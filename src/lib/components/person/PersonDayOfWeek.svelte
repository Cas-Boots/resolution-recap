<script lang="ts">
	import type { Metric } from '#lib/server/db/index.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { isCake } from '#lib/metrics.ts';
	import { weekdayName } from './text';

	interface Props {
		calendarData: Record<string, { total: number; byMetric: Record<string, number> }>;
		metrics: Metric[];
	}

	let { calendarData, metrics }: Props = $props();

	const columns = $derived.by(() => {
		const result = Array.from({ length: 7 }, () => ({ other: 0, cake: 0 }));
		for (const [date, counts] of Object.entries(calendarData)) {
			const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
			for (const [metric, count] of Object.entries(counts.byMetric)) result[weekday][isCake(metric) ? 'cake' : 'other'] += count;
		}
		return result;
	});
	const max = $derived(Math.max(1, ...columns.map((c) => c.other + c.cake)));
	const busiest = $derived(columns.reduce((best, c, i) => (c.other + c.cake > columns[best].other + columns[best].cake ? i : best), 0));
	const cake = $derived(metrics.find((m) => isCake(m.name)));
	const others = $derived(metrics.filter((m) => !isCake(m.name)));
	const hasCake = $derived(columns.some((c) => c.cake > 0));
	const label = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.name_nl);
</script>

<p class="text-gray-700">
	{L('Vooral actief op', 'Most active on')} <strong class="text-gray-900">{weekdayName(busiest, 'long')}</strong>.
</p>

<div class="mt-4 flex h-44 gap-2" role="img" aria-label={columns.map((c, i) => `${weekdayName(i, 'long')}: ${c.other + c.cake}`).join(', ')}>
	{#each columns as column, i}
		<div class="flex min-w-0 flex-1 flex-col text-center">
			<div class="flex flex-1 flex-col justify-end gap-0.5">
				<span class="text-sm {i === busiest ? 'font-bold text-gray-900' : 'text-gray-700'}">{column.other + column.cake}</span>
				{#if column.cake > 0}<div class="rounded-sm bg-cake" style="height: {(column.cake / max) * 78}%"></div>{/if}
				<div class="min-h-0.5 rounded-sm bg-solid" style="height: {(column.other / max) * 78}%"></div>
			</div>
			<span class="mt-1 text-sm text-gray-700">{weekdayName(i)}</span>
		</div>
	{/each}
</div>

{#if hasCake && cake}
	<ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-700">
		<li><span class="mr-1.5 inline-block size-3 rounded-sm bg-solid"></span>{others.map(label).join(', ')}</li>
		<li><span class="mr-1.5 inline-block size-3 rounded-sm bg-cake"></span>{label(cake)}</li>
	</ul>
{/if}
