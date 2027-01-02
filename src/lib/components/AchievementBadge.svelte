<script lang="ts">
	// The ring fills up on the way there. Only the picture: the name always stands next to it.
	import { findAchievement, type Earned } from '#lib/achievements.ts';

	interface Props {
		achievement: Earned;
		/** Any CSS length */
		size?: string;
		/** A finished year has no way left to go */
		finished?: boolean;
	}
	let { achievement, size = '4.5rem', finished = false }: Props = $props();

	const known = $derived(findAchievement(achievement.key)!);
	const done = $derived(achievement.date !== null);
	const part = $derived(done ? 1 : finished || !achievement.target ? 0 : Math.min(1, achievement.count / achievement.target));
</script>

<span class={['badge', { done, cake: known.group === 'cake' }]} style="--size: {size}; --part: {part * 100}%" aria-hidden="true"><span>{known.emoji}</span></span>

<style>
	.badge {
		--ring: var(--color-solid);
		--inside: var(--color-brand-100);
		display: inline-grid;
		flex: none;
		place-items: center;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: conic-gradient(var(--ring) var(--part), var(--color-gray-200) 0);
	}
	.badge.cake {
		--ring: var(--color-cake);
		--inside: var(--color-berry-100);
	}
	.badge span {
		display: grid;
		place-items: center;
		width: 86%;
		height: 86%;
		border-radius: 50%;
		background: var(--color-surface);
		font-size: calc(var(--size) * 0.46);
		line-height: 1;
	}
	.badge.done span {
		background: var(--inside);
	}
	.badge:not(.done) span {
		filter: grayscale(1);
		color: rgb(0 0 0 / 0.45); /* also fades the emoji */
	}
</style>
