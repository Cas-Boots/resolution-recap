<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { metricLabel, type Metric } from './stats';

	let { metrics, selected = $bindable() }: { metrics: Metric[]; selected: number } = $props();
</script>

{#if metrics.length > 1}
	<div class="flex flex-wrap gap-2 print:hidden" role="group" aria-label={L('Onderdeel', 'Metric')}>
		{#each metrics as metric (metric.id)}
			<button type="button" class="chip" aria-pressed={selected === metric.id} onclick={() => (selected = metric.id)}>
				<ActivityIcon {metric} /> {metricLabel(metric)}
			</button>
		{/each}
	</div>
{/if}
