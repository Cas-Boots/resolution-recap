<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';

	/** Profile photos in a row. Write the names next to it, or in a label: this is only for the eye. */
	let { people, size = '1.75rem' }: { people: { id: number; name: string; emoji: string }[]; size?: string } = $props();
</script>

<span class="faces" aria-hidden="true" style="--size: {size}">
	{#each people as person (person.id)}<span class="face"><Avatar name={person.name} emoji={person.emoji} {size} /></span>{/each}
</span>

<style>
	.faces {
		display: inline-flex;
		flex: none;
	}
	.face {
		display: grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: var(--color-gray-100);
		box-shadow: 0 0 0 2px var(--color-surface);
		font-size: calc(var(--size) * 0.6);
		line-height: 1;
	}
	.face + .face {
		margin-left: calc(var(--size) * -0.2);
	}
</style>
