<script lang="ts">
	import { metricEmoji } from '$lib/metrics';
	import { emojiIcon, sportIcon } from '$lib/sportIcons';

	interface Props {
		/** Tag of the sport. Without one the icon is that of the metric */
		sport?: string | null;
		metric?: { name: string; emoji?: string | null };
		size?: string;
	}

	let { sport, metric, size = '1.25em' }: Props = $props();

	const icon = $derived.by(() => {
		if (sport) return sportIcon(sport);
		const emoji = metric ? metricEmoji(metric.name, metric.emoji) : '';
		const svg = emojiIcon(emoji);
		return svg ? { svg } : { emoji };
	});
</script>

<!-- The name is always next to it. It takes the colour of the text -->
{#if 'svg' in icon}<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="width: {size}; height: {size}" class="inline-block shrink-0 align-[-0.25em]">{@html icon.svg}</svg>{:else if icon.emoji}<span aria-hidden="true" style="font-size: calc({size} * 0.85)" class="shrink-0 leading-none">{icon.emoji}</span>{/if}
