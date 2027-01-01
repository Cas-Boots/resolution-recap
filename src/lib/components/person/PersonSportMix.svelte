<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { num, sport } from './text';

	interface Props {
		/** Most frequent first */
		sportCounts: { tag: string; count: number }[];
		limit?: number;
	}

	let { sportCounts, limit }: Props = $props();

	const shown = $derived(limit ? sportCounts.slice(0, limit) : sportCounts);
	const max = $derived(Math.max(1, ...sportCounts.map((s) => s.count)));
</script>

<ul class="space-y-3">
	{#each shown as { tag, count } (tag)}
		{const info = $derived(sport(tag))}
		<li>
			<div class="flex items-center justify-between gap-3 text-gray-900">
				<span class="flex min-w-0 items-center gap-2"><ActivityIcon sport={tag} size="2rem" /> {info.name}</span>
				<strong>{num(count)}</strong>
			</div>
			<div class="mt-1 h-2.5 rounded-sm bg-gray-100" aria-hidden="true">
				<div class="h-full rounded-sm bg-solid" style="width: {(count / max) * 100}%"></div>
			</div>
		</li>
	{/each}
</ul>
