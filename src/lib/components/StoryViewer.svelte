<script lang="ts" module>
	export interface Story {
		/** The entry; one entry can have several photos */
		id: number;
		photo: string;
		person: { name: string; emoji: string };
		what: string;
		/** Of the sport or metric; sets have none */
		icon?: { sport?: string; metric: { name: string; emoji: string } };
		when: string;
		src: string;
		/** Square, for lists */
		small: string;
		alt: string;
	}
</script>

<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import type { Snippet } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { groupBy } from '#lib/groupBy.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import X from '@lucide/svelte/icons/x';

	interface Props {
		stories: Story[];
		onseen: (id: number) => void;
		/** Shown under the photo */
		reactions: Snippet<[Story]>;
		/** An album: nothing moves on by itself, and a counter instead of bars */
		album?: boolean;
	}
	let { stories, onseen, reactions, album = false }: Props = $props();

	const SECONDS = 6;
	let dialog: HTMLDialogElement;
	let ids = $state<number[]>([]);
	let index = $state(0);
	let open = $state(false);
	let held = $state(false);
	/** Somebody is writing a reply */
	let writing = $state(false);
	let loaded = $state(false);
	/** With reduced motion nothing moves on by itself */
	let calm = $state(false);

	// By id, because the feed may refresh while this is open
	const byId = $derived(groupBy(stories, (s) => s.id));
	const list = $derived(ids.flatMap((id) => byId.get(id) ?? []));
	const story = $derived(list[index]);
	/** The bars only count the photos of this one person */
	const same = $derived(list.filter((s) => s.person.name === story?.person.name));
	const place = $derived(same.indexOf(story));

	/** `photo`: start with this one instead of the first */
	export function play(queue: number[], photo?: string) {
		calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		ids = queue;
		index = Math.max(0, list.findIndex((s) => s.photo === photo));
		loaded = held = writing = false;
		open = true;
		dialog.showModal();
	}

	$effect(() => {
		if (open && story) onseen(story.id);
		else if (open && list.length > 0) index = list.length - 1; // the last one was deleted
		else if (open) dialog.close();
	});

	function go(step: number) {
		if (index + step >= list.length) return dialog.close();
		if (index + step < 0) return;
		index += step;
		loaded = false;
	}

	let pressedAt = 0;
	let from = { x: 0, y: 0 };
	function down(event: PointerEvent) {
		pressedAt = Date.now();
		from = { x: event.clientX, y: event.clientY };
		held = true;
	}
	function up(event: PointerEvent) {
		if (!held) return;
		held = false;
		const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
		if (dy > 80 && dy > Math.abs(dx)) return dialog.close();
		if (Math.abs(dx) > 50) return go(dx < 0 ? 1 : -1);
		// Holding a photo only pauses it
		if (Date.now() - pressedAt > 350) return;
		const r = (event.currentTarget as Element).getBoundingClientRect();
		go(event.clientX - r.left < r.width / 3 ? -1 : 1);
	}
</script>

<svelte:window onkeydown={(e) => open && !writing && (e.key === 'ArrowRight' ? go(1) : e.key === 'ArrowLeft' && go(-1))} />

<dialog bind:this={dialog} onclose={() => (open = false)} aria-label={L('Foto’s bekijken', 'View photos')} class="story">
	{#if open && story}
		{#if !album}<div class="bars" aria-hidden="true">
			{#each same as s, i (s.src)}
				<span><i class={{ done: i < place, now: i === place && loaded }} style="animation-duration: {SECONDS}s; animation-play-state: {held || writing ? 'paused' : 'running'}" onanimationend={() => !calm && go(1)}></i></span>
			{/each}
		</div>{/if}
		<header class="flex items-center gap-3 px-3 py-2">
			<span class="text-3xl leading-none"><Avatar name={story.person.name} emoji={story.person.emoji} size="2.5rem" /></span>
			<p class="min-w-0 flex-1 leading-tight" aria-live="polite">
				<strong class="block truncate text-lg">{story.person.name}</strong>
				{#if story.icon}<ActivityIcon {...story.icon} />{/if} {story.what}, {story.when}
			</p>
			{#if album}<p class="shrink-0 text-sm">{index + 1} {L('van', 'of')} {list.length}</p>{/if}
			<button type="button" onclick={() => dialog.close()} aria-label={L('Sluiten', 'Close')} class="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/15"><X size={26} aria-hidden="true" /></button>
		</header>
		<!-- The arrow keys and the buttons below do the same -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="photo" onpointerdown={down} onpointerup={up} onpointercancel={() => (held = false)} oncontextmenu={(e) => e.preventDefault()}>
			{#key story.src}<img src={story.src} alt={story.alt} draggable="false" onload={() => (loaded = true)} onerror={() => (loaded = true)} />{/key}
			{#if list[index + 1]}<img src={list[index + 1].src} alt="" class="hidden" />{/if}
		</div>
		<div class="sr-only">
			<button type="button" onclick={() => go(-1)}>{L('Vorige foto', 'Previous photo')}</button>
			<button type="button" onclick={() => go(1)}>{L('Volgende foto', 'Next photo')}</button>
		</div>
		<footer class="px-3 pt-2" onfocusin={(e) => (writing = e.target instanceof HTMLInputElement)} onfocusout={() => (writing = false)}>{#key story.id}{@render reactions(story)}{/key}</footer>
	{/if}
</dialog>

<style>
	.story {
		width: min(30rem, 100vw);
		max-width: none;
		height: min(56rem, 100dvh);
		max-height: none;
		margin: auto;
		padding: max(0.5rem, env(safe-area-inset-top)) 0 max(0.75rem, env(safe-area-inset-bottom));
		background: #0c1712;
		color: #fff;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.story[open] {
		display: flex;
		flex-direction: column;
	}
	.story::backdrop {
		background: rgb(5 20 14 / 0.9);
	}
	.bars {
		display: flex;
		gap: 0.25rem;
		padding-inline: 0.75rem;
	}
	.bars span {
		flex: 1;
		height: 4px;
		overflow: hidden;
		border-radius: 2px;
		background: rgb(255 255 255 / 0.3);
	}
	.bars i {
		display: block;
		width: 0;
		height: 100%;
		background: var(--color-gold);
	}
	.bars .done {
		width: 100%;
	}
	.bars .now {
		animation: fill linear forwards;
	}
	/* Nothing moves on while somebody is choosing an emoji */
	.story:has(:global(.more-emoji)) .now {
		animation-play-state: paused !important;
	}
	@keyframes fill {
		to {
			width: 100%;
		}
	}
	.photo {
		flex: 1;
		min-height: 0;
		touch-action: none;
	}
	.photo img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		pointer-events: none;
	}
	.photo .hidden {
		display: none;
	}
</style>
