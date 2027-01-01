<script lang="ts">
	import { L } from '#lib/stores/locale.svelte.ts';
	import { metricTitle, type Metric } from './stats';

	let { metrics, selected = $bindable() }: { metrics: Metric[]; selected: number } = $props();
</script>

{#if metrics.length > 1}
	<div class="flex flex-wrap gap-2 print:hidden" role="group" aria-label={L('Onderdeel', 'Metric')}>
		{#each metrics as metric (metric.id)}
			<button type="button" class="chip" aria-pressed={selected === metric.id} onclick={() => (selected = metric.id)}>
				{metricTitle(metric)}
			</button>
		{/each}
	</div>
{/if}
