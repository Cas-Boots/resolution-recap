<script lang="ts">
	let { current, longest }: { current: number; longest: number } = $props();

	const colorClass = $derived.by(() => {
		if (current === 0) return 'bg-gray-100 text-gray-500 ';
		if (current >= 30) return 'bg-cake text-white';
		if (current >= 14) return 'bg-berry-100 text-berry-700 ';
		if (current >= 7)  return 'bg-gold-100 text-gold-700 ';
		return 'bg-gold-100 text-gold-700 ';
	});

	// Mark when current streak equals the all-time longest (personal best run)
	const isPB = $derived(current > 0 && current === longest && longest > 0);
</script>

{#if current > 0}
	<span
		class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold {colorClass}"
		title="Current: {current}d · Longest: {longest}d"
	>
		🔥 {current}d{isPB ? ' ★' : ''}
	</span>
{/if}
