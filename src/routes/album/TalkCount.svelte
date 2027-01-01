<script lang="ts">
	// On a small photo: how many people reacted or said something
	import { L } from '#lib/stores/locale.svelte.ts';

	let { reactions, replies }: { reactions: { emoji: string }[]; replies: unknown[] } = $props();
	const count = $derived(reactions.length + replies.length);
</script>

{#if count > 0}
	<span><i aria-hidden="true">{replies.length > 0 ? '💬' : reactions[0].emoji}</i> {count}<span class="sr-only"> {count === 1 ? L('reactie', 'reaction') : L('reacties', 'reactions')}</span></span>
{/if}

<style>
	span:not(.sr-only) {
		position: absolute;
		right: 0.25rem;
		bottom: 0.25rem;
		padding: 0.1rem 0.4rem;
		border-radius: 1rem;
		background: rgb(5 20 14 / 0.75);
		color: #fff;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.4;
	}
	i {
		font-style: normal;
	}
</style>
