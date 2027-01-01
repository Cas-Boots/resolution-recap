<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { num } from './text';
	import { L } from '#lib/stores/locale.svelte.ts';

	interface Side {
		name: string;
		emoji: string;
		score: number | null;
	}

	interface Props {
		title: string;
		subtitle?: string;
		a: Side;
		b: Side;
	}

	let { title, subtitle, a, b }: Props = $props();

	const max = $derived(Math.max(a.score ?? 0, b.score ?? 0, 1));
	const sides = $derived([
		{ ...a, color: 'bg-solid', wins: (a.score ?? 0) > (b.score ?? 0) },
		{ ...b, color: 'bg-gray-400', wins: (b.score ?? 0) > (a.score ?? 0) }
	]);
</script>

<div>
	<h3 class="font-bold text-gray-900">
		{title}
		{#if subtitle}<span class="font-normal text-sm text-gray-600">{subtitle}</span>{/if}
	</h3>
	<div class="mt-2 space-y-2">
		{#each sides as side}
			<div class="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2">
				<span class="truncate text-sm {side.wins ? 'font-bold text-gray-900' : 'text-gray-700'}"><Avatar name={side.name} emoji={side.emoji} /> {side.name}</span>
				<span class="block h-5 rounded-sm bg-gray-100">
					<span class="block h-full rounded-sm {side.color}" style="width: {((side.score ?? 0) / max) * 100}%"></span>
				</span>
				<span class="text-right {side.wins ? 'score text-lg text-gray-900' : 'text-gray-700'}">
					{side.score === null ? L('geen', 'none') : num(side.score)}
				</span>
			</div>
		{/each}
	</div>
</div>
