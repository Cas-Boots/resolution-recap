<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import NotifyCard from '$lib/components/NotifyCard.svelte';
	import StoryViewer from '$lib/components/StoryViewer.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { FEED_DAYS, REACTIONS } from '$lib/feed';
	import { translateMetric } from '$lib/i18n';
	import { metricEmoji } from '$lib/metrics';
	import { localDateString } from '$lib/seasonRules';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	type Post = PageData['posts'][number];

	const t = $derived(getT());
	let error = $state('');

	onMount(() => {
		const refresh = () => void (document.hidden || invalidateAll());
		document.addEventListener('visibilitychange', refresh);
		return () => document.removeEventListener('visibilitychange', refresh);
	});

	function what(post: Post): string {
		const sport = post.sport && post.metric.id === data.sportingMetricId ? findSport(canonicalSportTag(post.sport)) : undefined;
		if (sport) return `${sport.emoji} ${t.sports[sport.translationKey] ?? sport.englishLabel}`;
		return `${metricEmoji(post.metric.name, post.metric.emoji)} ${translateMetric(post.metric.name, getLocale(), post.metric.name_nl)}`;
	}

	// --- Stories: per person, oldest first, like they happened ---
	const SEEN = 'stories-seen';
	let viewer: StoryViewer;
	let seen = $state<number[]>([]);
	onMount(() => {
		try {
			seen = JSON.parse(localStorage.getItem(SEEN) ?? '[]');
		} catch {
			// Everything counts as new then
		}
	});
	function markSeen(id: number) {
		if (seen.includes(id)) return;
		seen = [...seen, id].filter((i) => data.posts.some((p) => p.id === i)); // forget what left the feed
		try {
			localStorage.setItem(SEEN, JSON.stringify(seen));
		} catch {
			// Private mode
		}
	}
	const src = (post: Post) => `${base}/api/entries/${post.id}/photo?v=${post.photo}`;
	const alt = (post: Post) => L(`Foto van ${post.person.name}: ${what(post)}`, `Photo by ${post.person.name}: ${what(post)}`) + (post.caption ? `. ${post.caption}` : '');
	const stories = $derived(data.posts.map((p) => ({ id: p.id, person: p.person, what: what(p), when: ago(p), src: src(p), alt: alt(p) })));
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
		return posted(post).toLocaleDateString(getDateLocale(), { weekday: 'long' });
	}

	/** Only when it was logged for another day than it was posted */
	function otherDay(post: Post): string {
		if (post.entryDate === localDateString(posted(post))) return '';
		return L('van ', 'from ') + new Date(`${post.entryDate}T12:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
	}

	const mine = (post: Post) => post.reactions.find((r) => r.person_id === data.personId)?.emoji;

	async function react(post: Post, emoji: string) {
		error = '';
		const res = await fetch(`${base}/api/feed/${post.id}/reaction`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ emoji: mine(post) === emoji ? null : emoji })
		}).catch(() => null);
		if (!res?.ok) error = L('Je reactie is niet verstuurd. Probeer het opnieuw.', 'Your reaction was not sent. Try again.');
		await invalidateAll();
	}
</script>

{#snippet reactionsOf(post: Post)}
	{#if data.personId && !post.own}
		<div class="flex gap-2" role="group" aria-label={L(`Reageer op ${post.person.name}`, `React to ${post.person.name}`)}>
			{#each REACTIONS as emoji}
				<button type="button" aria-pressed={mine(post) === emoji} onclick={() => react(post, emoji)} class="reaction">{emoji}</button>
			{/each}
		</div>
	{/if}
	{#if post.reactions.length > 0}
		<p class="flex flex-wrap gap-x-3 {data.personId && !post.own ? 'mt-2' : ''}">
			{#each post.reactions as r (r.person_id)}<span>{r.emoji} {r.name}</span>{/each}
		</p>
	{/if}
{/snippet}

<PageHeader title="Feed" subtitle={L(`De foto’s van iedereen, van de laatste ${FEED_DAYS} dagen.`, `Everybody’s photos from the last ${FEED_DAYS} days.`)} seasonMenu={false} />

<div class="mx-auto max-w-lg space-y-5">
	{#if people.length > 0}
		<section aria-label={L('Verhalen', 'Stories')} class="stories scrollbar-hide">
			{#each people as p (p.name)}
				<button type="button" onclick={() => playFrom(p.name)} aria-label={p.fresh ? L(`Nieuwe foto’s van ${p.name} bekijken`, `View new photos by ${p.name}`) : L(`Foto’s van ${p.name} bekijken`, `View photos by ${p.name}`)}>
					<span class="circle" class:fresh={p.fresh}><Avatar name={p.name} emoji={p.emoji} size="3.5rem" /></span>
					<span class="max-w-full truncate" class:font-bold={p.fresh}>{p.name}</span>
				</button>
			{/each}
		</section>
	{/if}
	<NotifyCard />
	{#if error}<p role="alert" class="rounded-lg bg-danger-50 p-3 text-danger-700">{error}</p>{/if}

	{#each data.posts as post (post.id)}
		<article class="card overflow-hidden">
			<header class="flex items-center gap-3 p-3">
				<span class="text-3xl leading-none"><Avatar name={post.person.name} emoji={post.person.emoji} size="2.75rem" /></span>
				<div class="min-w-0 flex-1">
					<h2 class="truncate text-lg font-extrabold leading-tight">{post.person.name}</h2>
					<p class="text-gray-700">{what(post)} {otherDay(post)}</p>
				</div>
				<time datetime={posted(post).toISOString()} class="shrink-0 self-start pt-0.5 text-sm text-gray-600">{ago(post)}</time>
			</header>
			<button type="button" onclick={() => viewer.play([post.id])} class="block w-full bg-[#0c1712]">
				<img src={src(post)} alt={alt(post)} loading="lazy" class="photo" />
			</button>
			{#if (data.personId && !post.own) || post.reactions.length > 0}<footer class="p-3">{@render reactionsOf(post)}</footer>{/if}
		</article>
	{:else}
		<div class="card p-6 text-center">
			<p class="text-4xl" aria-hidden="true">📸</p>
			<h2 class="mt-2 text-xl font-extrabold">{L('Nog geen foto’s', 'No photos yet')}</h2>
			<p class="mt-1 text-gray-700">{L('Wie zet de eerste neer?', 'Who posts the first one?')}</p>
			{#if data.personId}<a href="{base}/log" class="btn btn-solid mt-4">{L('Loggen', 'Log')}</a>{/if}
		</div>
	{/each}
</div>

<StoryViewer bind:this={viewer} {stories} onseen={markSeen}>
	{#snippet reactions(story)}
		{@const post = data.posts.find((p) => p.id === story.id)}
		{#if post}{@render reactionsOf(post)}{/if}
	{/snippet}
</StoryViewer>

<style>
	.photo {
		display: block;
		width: 100%;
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
	.reaction {
		flex: 1;
		min-height: 2.75rem;
		border: 2px solid var(--color-gray-200);
		border-radius: 0.75rem;
		font-size: 1.375rem;
		line-height: 1;
	}
	.reaction:active {
		transform: scale(0.94);
	}
	.reaction[aria-pressed='true'] {
		border-color: var(--color-solid);
		background: var(--color-brand-100);
	}
</style>
