<script lang="ts">
	import { L } from '#lib/stores/locale.svelte.ts';

	let { count }: { count: number } = $props();
</script>

{#if count > 0}
	<span class="count"><span aria-hidden="true">{count > 99 ? '99+' : count}</span><span class="sr-only">, {count} {L('te bekijken', 'to review')}</span></span>
{/if}

<style>
	.count {
		display: inline-grid;
		place-items: center;
		min-width: 1.25rem;
		height: 1.25rem;
		padding: 0 0.3rem;
		border-radius: 999px;
		background: var(--color-alert);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 700;
		line-height: 1;
	}
</style>
