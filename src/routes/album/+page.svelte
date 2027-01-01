<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import PostTalk from '$lib/components/PostTalk.svelte';
	import StoryViewer from '$lib/components/StoryViewer.svelte';
	import { groupBy } from '$lib/groupBy';
	import { postStories, postTitle } from '$lib/posts';
	import { localDateString } from '$lib/seasonRules';
	import { getDateLocale, L } from '$lib/stores/locale.svelte';
	import Download from '@lucide/svelte/icons/download';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const PAGE = 60;

	// From the standings you get to the photos of one person
	let person = $state<string | null>(data.people.find((p) => p.name === page.url.searchParams.get('person'))?.name ?? null);
	/** What postTitle() says, so cake and sports are in one list */
	let title = $state('');
	let loved = $state(false);
	let limit = $state(PAGE);
	let viewer: StoryViewer;
	let error = $state('');

	const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'short', day: 'numeric', month: 'long' });
	const posts = $derived(new Map(data.posts.map((p) => [p.id, p])));
	const titles = $derived([...new Set(data.posts.map(postTitle))].sort((a, b) => a.replace(/^\S+ /, '').localeCompare(b.replace(/^\S+ /, ''))));
	const matching = $derived(data.posts.filter((p) => (person === null || p.person.name === person) && (!title || postTitle(p) === title)));
	const love = (p: PageData['posts'][number]) => p.reactions.length + p.replies.length;
	const shown = $derived(loved ? matching.filter((p) => love(p) > 0).sort((a, b) => love(b) - love(a)) : matching);
	const stories = $derived(shown.flatMap((p) => postStories(p, day(p.entryDate))));
	const months = $derived([...groupBy(stories.slice(0, limit), (s) => (loved ? '' : posts.get(s.id)!.entryDate.slice(0, 7)))]);
	const monthName = (month: string) => !month ? L('Meeste reacties', 'Most reactions') : new Date(`${month}-15T12:00:00`).toLocaleDateString(getDateLocale(), { month: 'long' });

	/** The same day some months ago; the longest ago that has a photo */
	const memory = $derived.by(() => {
		const now = new Date();
		for (let months = 11; months > 0; months--) {
			const then = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
			if (then.getDate() !== now.getDate()) continue; // there is no 31 February
			const found = data.posts.filter((p) => p.entryDate === localDateString(then) && !p.votedOut);
			if (found.length > 0) return { months, posts: found };
		}
		return null;
	});
	function showMemory() {
		[person, title, loved] = [null, '', false];
		void tick().then(() => viewer.play(memory!.posts.map((p) => p.id)));
	}

	async function removePhoto(id: number, photo: string) {
		if (!confirm(L('Deze foto verwijderen?', 'Delete this photo?'))) return;
		const res = await fetch(`${base}/api/entries/${id}/photo?v=${photo}`, { method: 'DELETE' }).catch(() => null);
		error = res?.ok ? '' : L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting failed. Try again.');
		await invalidateAll();
	}
</script>

<PageHeader title={data.year ? `Album ${data.year}` : 'Album'} subtitle={L('Alle foto’s van het jaar, van iedereen.', 'All photos of the year, from everybody.')}>
	{#snippet actions()}
		{#if data.posts.length > 0}
			<a href="{base}/api/album/download" download class="on-field"><Download size={18} aria-hidden="true" /> {L('Alles downloaden', 'Download all')}</a>
		{/if}
	{/snippet}
</PageHeader>

{#if data.posts.length === 0}
	<div class="card p-6 text-center">
		<p class="text-4xl" aria-hidden="true">📸</p>
		<h2 class="mt-2 text-xl font-extrabold">{L('Het album is nog leeg', 'The album is still empty')}</h2>
		<p class="mt-1 text-gray-700">{L('Elke foto die iemand logt, komt hier te staan.', 'Every photo that somebody logs will appear here.')}</p>
	</div>
{:else}
	<div class="space-y-6">
		{#if memory}
			{@const [s] = postStories(memory.posts[0], '')}
			<button type="button" onclick={showMemory} class="card flex w-full items-center gap-4 p-3 text-left">
				<img src={s.small} alt="" class="h-20 w-20 rounded-lg object-cover" />
				<span><strong class="block text-lg">{memory.months === 1 ? L('Vandaag een maand geleden', 'A month ago today') : L(`Vandaag ${memory.months} maanden geleden`, `${memory.months} months ago today`)}</strong>{s.person.name}, {s.what}</span>
			</button>
		{/if}
		<div class="space-y-3">
			<div class="flex flex-wrap gap-2" role="group" aria-label={L('Van wie?', 'Whose?')}>
				<button type="button" class="chip" aria-pressed={person === null} onclick={() => ((person = null), (limit = PAGE))}>{L('Iedereen', 'Everyone')}</button>
				{#each data.people as p (p.name)}
					<button type="button" class="chip" aria-pressed={person === p.name} onclick={() => ((person = p.name), (limit = PAGE))}><Avatar name={p.name} emoji={p.emoji} /> {p.name}</button>
				{/each}
			</div>
			<div class="flex gap-2">
				<button type="button" class="chip shrink-0" aria-pressed={loved} onclick={() => ((loved = !loved), (limit = PAGE))}>❤️ {L('Meeste reacties', 'Most reactions')}</button>
				{#if titles.length > 1}
					<select bind:value={title} onchange={() => (limit = PAGE)} aria-label={L('Wat?', 'What?')} class="field min-w-0 flex-1">
						<option value="">{L('Alle sporten en taart', 'All sports and cake')}</option>
						{#each titles as name}<option value={name}>{name}</option>{/each}
					</select>
				{/if}
			</div>
		</div>

		{#each months as [month, items] (month)}
			<section>
				<h2 class="mb-2 text-xl font-extrabold first-letter:uppercase">{monthName(month)}</h2>
				<ul class="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-5">
					{#each items as s (s.src)}
						<li>
							<button type="button" class="photo" onclick={() => viewer.play(shown.map((p) => p.id), s.photo)}>
								<img src={s.small} alt="{s.alt}, {s.when}" loading="lazy" decoding="async" width="360" height="360" />
								{#if posts.get(s.id)?.votedOut}<span>{L('Telt niet', 'Not counted')}</span>{/if}
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="card p-6 text-gray-700">{loved ? L('Nog niemand heeft op deze foto’s gereageerd.', 'Nobody has reacted to these photos yet.') : L('Hier zijn nog geen foto’s van.', 'There are no photos of this yet.')}</p>
		{/each}

		{#if stories.length > limit}
			<button type="button" class="btn btn-quiet w-full" onclick={() => (limit += PAGE)}>{L('Meer laten zien', 'Show more')} ({stories.length - limit})</button>
		{/if}
	</div>
{/if}

<StoryViewer bind:this={viewer} {stories} onseen={() => {}} album>
	{#snippet reactions(story)}
		{@const post = posts.get(story.id)}
		{#if post}
			{#if post.own && post.votable && post.photos.length > 1}
				<button type="button" class="min-h-11 underline underline-offset-4" onclick={() => removePhoto(post.id, story.photo)}>{L('Deze foto verwijderen', 'Delete this photo')}</button>
				{#if error}<p role="alert" class="font-semibold text-gold">{error}</p>{/if}
			{/if}
			<PostTalk {post} personId={data.personId} dark />
		{/if}
	{/snippet}
</StoryViewer>

<style>
	.photo {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 0.375rem;
		background: var(--color-gray-200);
	}
	.photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo span {
		position: absolute;
		inset: auto 0 0;
		padding: 0.15rem;
		background: var(--color-alert);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 700;
	}
</style>
