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

	// Small fixed offsets, so it looks drawn by hand but never jumps between renders
	const wobble = (i: number, k: number) => (((i * 7 + k * 13) % 5) - 2) * 0.45;
</script>

<span class="inline-flex flex-wrap gap-x-1.5 gap-y-1 {className}" aria-hidden="true">
	{#each bundles as bundle, i}
		<svg width={size * 1.15} height={size} viewBox="0 0 23 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
			{#each Array(Math.min(4, bundle.marks)) as _, k}
				<path d="M{4 + k * 5 + wobble(i, k)} 2.5 L{4 + k * 5 - wobble(i, k + 2)} 17.5" opacity={k < bundle.done ? 1 : 0.22} />
			{/each}
			{#if bundle.marks === 5}
				<path d="M1.5 {14.5 + wobble(i, 1)} L21.5 {5 + wobble(i, 3)}" opacity={bundle.done === 5 ? 1 : 0.22} />
			{/if}
		</svg>
	{/each}
</span>
