<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import { formatDay } from '#lib/dates.ts';
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { onMount } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import NotifyCard from '#lib/components/NotifyCard.svelte';
	import StoryViewer from '#lib/components/StoryViewer.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { FEED_DAYS } from '#lib/feed.ts';
	import { findAchievement } from '#lib/achievements.ts';
	import { achievementName } from '#lib/achievementText.ts';
	import { postIcon, postStories, postTitle } from '#lib/posts.ts';
	import { localDateString } from '#lib/seasonRules.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import Camera from '@lucide/svelte/icons/camera';
	import EntrySheet from '#lib/components/EntrySheet.svelte';
	import PostTalk from '#lib/components/PostTalk.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	type Post = PageData['posts'][number];

	onMount(() => {
		const refresh = () => void (document.hidden || refreshAll());
		document.addEventListener('visibilitychange', refresh);
		return () => document.removeEventListener('visibilitychange', refresh);
	});

	// --- Stories: per person, oldest first, like they happened ---
	const SEEN = 'stories-seen';
	let viewer: StoryViewer;
	let sheet: EntrySheet;
	let seen = $state<number[]>([]);
	onMount(() => {
		try {
			seen = JSON.parse(localStorage.getItem(SEEN) ?? '[]');
		} catch {
			// Everything counts as new then
		}
	});
	function markSeen(id: number) {
		tellSeen(id);
		if (seen.includes(id)) return;
		seen = [...seen, id].filter((i) => data.posts.some((p) => p.id === i)); // forget what left the feed
		try {
			localStorage.setItem(SEEN, JSON.stringify(seen));
		} catch {
			// Private mode
		}
	}
	const stories = $derived(data.posts.flatMap((p) => postStories(p, ago(p))));
	const people = $derived.by(() => {
		const names = [...new Set(data.posts.map((p) => p.person.name))];
		const list = names.map((name) => {
			const posts = data.posts.filter((p) => p.person.name === name).reverse();
			return { ...posts[0].person, ids: posts.map((p) => p.id), fresh: posts.some((p) => !p.own && !seen.includes(p.id)) };
		});
		return [...list.filter((p) => p.fresh), ...list.filter((p) => !p.fresh)];
	});
	/** This person from their first new photo, and then on to the next people with something new */
	function playFrom(name: string) {
		const fresh = (ids: number[]) => ids.filter((id) => !seen.includes(id));
		const start = people.findIndex((p) => p.name === name);
		const own = fresh(people[start].ids);
		const next = people[start].fresh ? people.slice(start + 1).filter((p) => p.fresh).flatMap((p) => fresh(p.ids)) : [];
		viewer.play([...(people[start].fresh && own.length ? own : people[start].ids), ...next]);
	}

	// SQLite keeps UTC
	function posted(post: Post): Date {
		return new Date(`${post.postedAt.replace(' ', 'T')}Z`);
	}

	function ago(post: Post): string {
		const minutes = Math.max(0, Math.round((Date.now() - posted(post).getTime()) / 60_000));
		if (minutes < 1) return L('zojuist', 'just now');
		if (minutes < 60) return L(`${minutes} min geleden`, `${minutes} min ago`);
		const hours = Math.round(minutes / 60);
		if (hours < 24) return L(`${hours} uur geleden`, `${hours} h ago`);
		return formatDay(posted(post), getDateLocale(), { weekday: 'long' });
	}

	/** Only when it was logged for another day than it was posted */
	function otherDay(post: Post): string {
		if (post.entryDate === localDateString(posted(post))) return '';
		return L('van ', 'from ') + entryDay(post);
	}
	const entryDay = (post: Post) => formatDay(new Date(`${post.entryDate}T12:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });

	// --- "Seen by" for who posted it ---
	/** Writing a reply: the camera button would be in the way */
	let writing = $state(false);
	let doneWriting: ReturnType<typeof setTimeout>;
	function focused(event: FocusEvent) {
		if (!(event.target as Element).closest('form')) return;
		clearTimeout(doneWriting);
		writing = true;
	}
	/** Not at once: the camera button would land under the finger that taps "send" */
	function blurred() {
		clearTimeout(doneWriting);
		doneWriting = setTimeout(() => (writing = false), 500);
	}
	const told = new Set<number>();
	function tellSeen(id: number) {
		const post = data.posts.find((p) => p.id === id);
		if (!data.personId || !post || post.own || told.has(id)) return;
		told.add(id);
		void callApi(`feed/${id}/view`, 'POST').then(({ ok }) => ok || told.delete(id));
	}
	/** Scrolling past does not count: half of the photo, or half a screen of it, for a second */
	const watch = (id: number) => (node: HTMLElement) => {
		let timer: ReturnType<typeof setTimeout>;
		const observer = new IntersectionObserver(
			([entry]) => {
				clearTimeout(timer);
				const enough = entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= innerHeight / 2;
				if (enough) timer = setTimeout(() => tellSeen(id), 1000);
			},
			{ threshold: [0.1, 0.2, 0.3, 0.4, 0.5] }
		);
		observer.observe(node);
		return () => (clearTimeout(timer), observer.disconnect());
	};
</script>

<PageHeader title="Feed" subtitle={L(`De foto’s van iedereen, van de laatste ${FEED_DAYS} dagen. Oudere staan in het album.`, `Everybody’s photos from the last ${FEED_DAYS} days. Older ones are in the album.`)} seasonMenu={false}>
	{#if data.streak.days > 1}
		<p class="mt-3 flex items-center gap-3">
			<span class="text-4xl" aria-hidden="true">🔥</span>
			<span class="leading-snug">
				<strong class="block text-lg">{L(`Al ${data.streak.days} dagen op rij een foto`, `A photo ${data.streak.days} days in a row`)}</strong>
				{data.streak.today ? L('Samen houden jullie de reeks vast.', 'Together you keep the streak going.') : L('Vandaag nog geen. Wie redt de reeks?', 'None today yet. Who saves the streak?')}
			</span>
		</p>
	{/if}
</PageHeader>

<div class="mx-auto max-w-lg space-y-5 {data.personId ? 'pb-24' : ''}" onfocusin={focused} onfocusout={blurred}>
	{#if people.length > 0}
		<section aria-label={L('Verhalen', 'Stories')} class="stories scrollbar-hide">
			{#each people as p (p.name)}
				<button type="button" onclick={() => playFrom(p.name)} aria-label={p.fresh ? L(`Nieuwe foto’s van ${p.name} bekijken`, `View new photos by ${p.name}`) : L(`Foto’s van ${p.name} bekijken`, `View photos by ${p.name}`)}>
					<span class={['circle', { fresh: p.fresh }]}><Avatar name={p.name} emoji={p.emoji} size="3.5rem" /></span>
					<span class={['max-w-full truncate', { 'font-bold': p.fresh }]}>{p.name}</span>
				</button>
			{/each}
		</section>
	{/if}
	{#each data.posts as post, n (post.id)}
		<article class="card overflow-hidden">
			<header class="flex items-center gap-3 p-3">
				<span class="text-3xl leading-none"><Avatar name={post.person.name} emoji={post.person.emoji} size="2.75rem" /></span>
				<div class="min-w-0 flex-1">
					<h2 class="truncate text-lg font-extrabold leading-tight">{post.person.name}</h2>
					<p class="text-gray-700"><ActivityIcon {...postIcon(post)} /> {postTitle(post)} {otherDay(post)}</p>
				</div>
				<time datetime={posted(post).toISOString()} class="shrink-0 self-start pt-0.5 text-sm text-gray-600">{ago(post)}</time>
			</header>
			{#if data.earned[post.id]}
				<p class="-mt-1 px-3 pb-3 font-semibold">
					<span class="font-normal">{L('Nieuwe prestatie:', 'New achievement:')}</span>
					{#each data.earned[post.id] as key, i (key)}{i > 0 ? ', ' : ''}<span aria-hidden="true">{findAchievement(key)?.emoji}</span> {achievementName(key)}{/each}
				</p>
			{/if}
			<div class="strip" {@attach watch(post.id)}>
				{#each stories.filter((s) => s.id === post.id) as s, i (s.photo)}
					{const shape = $derived(data.shapes[s.photo])}
					<button type="button" onclick={() => viewer.play([post.id], s.photo)}><img src="{s.src}&medium" alt={s.alt} width={shape?.width} height={shape?.height} loading={n + i === 0 ? 'eager' : 'lazy'} fetchpriority={n + i === 0 ? 'high' : 'auto'} decoding="async" class="photo" /></button>
				{/each}
			</div>
			{#if post.photos.length > 1}<p class="px-3 pt-2 text-sm text-gray-600">{L(`${post.photos.length} foto’s, veeg om ze te zien`, `${post.photos.length} photos, swipe to see them`)}</p>{/if}
			{#if data.personId || post.reactions.length > 0 || post.replies.length > 0}<footer class="p-3">
				{#if post.own && post.votable}
					<button type="button" onclick={() => sheet.open({ id: post.id, photos: post.photos, title: postTitle(post), day: entryDay(post) })} class="mb-1 min-h-11 font-semibold underline underline-offset-4">{L('Foto’s toevoegen of verwijderen', 'Add or delete photos')}</button>
				{/if}
				<PostTalk {post} personId={data.personId} />
			</footer>{/if}
		</article>
		<!-- It shows up a moment later: above the first photo it would push that down -->
		{#if n === 0}<NotifyCard />{/if}
	{:else}
		<NotifyCard />
		<div class="card p-6 text-center">
			<p class="text-4xl" aria-hidden="true">📸</p>
			<h2 class="mt-2 text-xl font-extrabold">{L('Nog geen foto’s', 'No photos yet')}</h2>
			<p class="mt-1 text-gray-700">{L('Wie zet de eerste neer?', 'Who posts the first one?')}</p>
			{#if data.personId}<a href={resolve('log?camera')} class="btn btn-solid mt-4">{L('Maak foto', 'Take photo')}</a>{/if}
		</div>
	{/each}
</div>

{#if data.personId && !writing}
	<a href={resolve('log?camera')} aria-label={L('Foto maken', 'Take photo')} class="shoot"><Camera size={30} aria-hidden="true" /></a>
{/if}

<EntrySheet bind:this={sheet} />

<StoryViewer bind:this={viewer} {stories} onseen={markSeen}>
	{#snippet reactions(story)}
		{const post = $derived(data.posts.find((p) => p.id === story.id))}
		{#if post}<PostTalk {post} personId={data.personId} dark />{/if}
	{/snippet}
</StoryViewer>

<style>
	.strip {
		display: flex;
		align-items: center;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		background: #0c1712;
	}
	.strip button {
		flex: 0 0 100%;
		scroll-snap-align: start;
	}
	/* The edge of the next photo shows that there is more */
	.strip button:not(:only-child) {
		flex-basis: 92%;
		padding-right: 4px;
	}
	.photo {
		display: block;
		width: 100%;
		height: auto;
		min-height: 12rem;
		max-height: 85vh;
		object-fit: contain; /* nothing that was put on the photo may fall off */
	}
	.stories {
		display: flex;
		gap: 0.75rem;
		overflow-x: auto;
		padding: 0.25rem;
	}
	.stories button {
		display: grid;
		flex: none;
		justify-items: center;
		gap: 0.25rem;
		width: 4.75rem;
	}
	.circle {
		display: grid;
		place-items: center;
		width: 4.5rem;
		height: 4.5rem;
		border: 4px solid var(--color-gray-300);
		border-radius: 50%;
		background: var(--color-surface);
		font-size: 2.25rem;
		line-height: 1;
	}
	.circle.fresh {
		border-color: var(--color-solid);
	}
	.shoot {
		position: fixed;
		z-index: 30;
		inset: auto max(1rem, calc(50vw - 16rem)) max(1.25rem, env(safe-area-inset-bottom)) auto;
		display: grid;
		place-items: center;
		width: 4.25rem;
		height: 4.25rem;
		border: 5px solid #fff;
		border-radius: 50%;
		background: var(--color-solid);
		color: #fff;
		box-shadow: 0 2px 14px rgb(0 0 0 / 0.45);
	}
	.shoot:active {
		transform: scale(0.93);
	}
</style>
