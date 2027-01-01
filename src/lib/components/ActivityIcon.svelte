<script lang="ts">
	import { metricEmoji } from '#lib/metrics.ts';
	import { emojiIcon, sportIcon } from '#lib/sportIcons.ts';

	interface Props {
		/** Tag of the sport. Without one the icon is that of the metric */
		sport?: string | null;
		metric?: { name: string; emoji?: string | null };
		size?: string;
	}

	let { sport, metric, size = '1.6em' }: Props = $props();

	const icon = $derived.by(() => {
		if (sport) return sportIcon(sport);
		const emoji = metric ? metricEmoji(metric.name, metric.emoji) : '';
		const src = emojiIcon(emoji);
		return src ? { src } : { emoji };
	});
</script>

<!-- The name is always next to it -->
{#if 'src' in icon}<img src={icon.src} alt="" draggable="false" style="width: {size}; height: {size}" class="inline-block max-w-none shrink-0 object-contain align-[-0.35em]" />{:else if icon.emoji}<span aria-hidden="true" style="font-size: calc({size} * 0.85)" class="shrink-0 leading-none">{icon.emoji}</span>{/if}
