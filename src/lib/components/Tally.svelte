<script lang="ts">
	/**
	 * A count drawn as tally marks, five to a bundle. Always show the number next to it:
	 * the marks are hidden from screen readers.
	 */
	interface Props {
		count: number;
		/** Draw the rest of the target as faint marks */
		target?: number | null;
		/** Height of a mark in px */
		size?: number;
		class?: string;
	}

	let { count, target = null, size = 18, class: className = '' }: Props = $props();

	const shown = $derived(Math.max(0, Math.floor(count)));
	const bundles = $derived.by(() => {
		const total = Math.max(shown, target ?? 0);
		return Array.from({ length: Math.ceil(total / 5) }, (_, i) => ({
			done: Math.min(5, Math.max(0, shown - i * 5)),
			marks: Math.min(5, total - i * 5)
		}));
	});

	// A mark that is added while you watch gets drawn; marks that were already there just appear
	// svelte-ignore state_referenced_locally
	let settled = $state(shown);
	$effect(() => {
		if (shown < settled) settled = shown;
		else if (shown > settled) {
			const timer = setTimeout(() => (settled = shown), 600);
			return () => clearTimeout(timer);
		}
	});

	// Small fixed offsets, so it looks drawn by hand but never jumps between renders
	const wobble = (i: number, k: number) => (((i * 7 + k * 13) % 5) - 2) * 0.45;
	const mark = (i: number, k: number) =>
		k === 4 ? `M1.5 ${14.5 + wobble(i, 1)} L21.5 ${5 + wobble(i, 3)}` : `M${4 + k * 5 + wobble(i, k)} 2.5 L${4 + k * 5 - wobble(i, k + 2)} 17.5`;
	/** Marks `from` up to `to` of a bundle in one path: a path for each mark made a page with hundreds of them slow */
	const marks = (i: number, from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, n) => mark(i, from + n)).join(' ');
</script>

<span class="inline-flex flex-wrap gap-x-1.5 gap-y-1 {className}" aria-hidden="true">
	{#each bundles as bundle, i}
		{const still = $derived(Math.min(bundle.done, Math.max(0, settled - i * 5)))}
		<svg width={size * 1.15} height={size} viewBox="0 0 23 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
			{#if still > 0}<path d={marks(i, 0, still)} />{/if}
			{#each { length: bundle.done - still } as _, n}<path d={mark(i, still + n)} pathLength="1" class="draw" />{/each}
			{#if bundle.marks > bundle.done}<path d={marks(i, bundle.done, bundle.marks)} opacity="0.22" />{/if}
		</svg>
	{/each}
</span>

<style>
	.draw {
		stroke-dasharray: 1;
		animation: draw 0.45s ease-out;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
	}
</style>
