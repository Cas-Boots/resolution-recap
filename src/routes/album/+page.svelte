<script lang="ts">
	import { callApi } from '#lib/api.ts';
	import { formatDay } from '#lib/dates.ts';
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import EntrySheet from '#lib/components/EntrySheet.svelte';
	import PhotoTalk from '#lib/components/PhotoTalk.svelte';
	import PostTalk from '#lib/components/PostTalk.svelte';
	import TalkCount from './TalkCount.svelte';
	import StoryViewer from '#lib/components/StoryViewer.svelte';
	import { groupBy } from '#lib/groupBy.ts';
	import { postStories, postTitle } from '#lib/posts.ts';
	import { localDateString } from '#lib/seasonRules.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import { setStories } from '#lib/photoSets.ts';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import SetForm from './SetForm.svelte';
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
	let sheet: EntrySheet;
	let error = $state('');

	/** Photos of a moment; this many show before you open it */
	const PREVIEW = 6;
	let setViewer: StoryViewer;
	let setForm: SetForm;
	const sets = $derived(
		loved || title ? [] : data.sets.filter((s) => person === null || s.person?.name === person || s.photos.some((p) => p.person?.name === person))
	);
	const fullDay = (date: string) => formatDay(new Date(`${date}T12:00:00`), getDateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
	const allSetStories = $derived(data.sets.flatMap((s) => setStories(s, fullDay(s.takenOn))));
	const photoCount = (n: number) => L(`${n} ${n === 1 ? 'foto' : 'foto’s'}`, `${n} ${n === 1 ? 'photo' : 'photos'}`);

	/** A notification opens the photo it is about, also when that is in the album of another year */
	afterNavigate(async () => {
		const query = page.url.searchParams;
		const [season, entry, set] = ['season', 'entry', 'set'].map((name) => Number(query.get(name)));
		const photo = query.get('photo') ?? undefined;
		if (!entry && !set) return;
		if (season && season !== page.data.seasonSwitch?.viewedId && (await callApi('view-season', 'POST', { seasonId: season })).ok) {
			// Without the season: once is enough
			location.replace(resolve(entry ? `album?entry=${entry}` : `album?set=${set}&photo=${photo}`));
			return;
		}
		// Without the photo in the address, or it would open again with every reload
		await goto(resolve('album'), { replace: true, reset: false });
		if (posts.has(entry)) {
			[person, title, loved] = [null, '', false];
			await tick();
			viewer.play([entry]);
		} else if (data.sets.some((s) => s.id === set)) setViewer.play([set], photo);
	});

	async function removeSetPhoto(id: number, photo: string) {
		if (!confirm(L('Deze foto verwijderen?', 'Delete this photo?'))) return;
		const res = await callApi(`album/sets/${id}/photo?v=${photo}`, 'DELETE');
		error = res.ok ? '' : L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting failed. Try again.');
		if (res.status) await refreshAll();
	}

	const day = (date: string) => formatDay(new Date(`${date}T12:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'long' });
	const posts = $derived(new Map(data.posts.map((p) => [p.id, p])));
	const titles = $derived([...new Set(data.posts.map(postTitle))].sort((a, b) => a.localeCompare(b)));
	const matching = $derived(data.posts.filter((p) => (person === null || p.person.name === person) && (!title || postTitle(p) === title)));
	const love = (p: PageData['posts'][number]) => p.reactions.length + p.replies.length;
	const shown = $derived(loved ? matching.filter((p) => love(p) > 0).sort((a, b) => love(b) - love(a)) : matching);
	const stories = $derived(shown.flatMap((p) => postStories(p, day(p.entryDate))));
	const months = $derived([...groupBy(stories.slice(0, limit), (s) => (loved ? '' : posts.get(s.id)!.entryDate.slice(0, 7)))]);
	const monthName = (month: string) => !month ? L('Meeste reacties', 'Most reactions') : formatDay(new Date(`${month}-15T12:00:00`), getDateLocale(), { month: 'long' });

	/** The same day some months ago; the longest ago that has a photo */
	const memory = $derived.by(() => {
		const now = new Date();
		for (let months = 11; months > 0; months--) {
			const then = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
			if (then.getDate() !== now.getDate()) continue; // there is no 31 February
			const date = localDateString(then);
			const found = data.posts.filter((p) => p.entryDate === date && !p.votedOut);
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
		const res = await callApi(`entries/${id}/photo?v=${photo}`, 'DELETE');
		error = res.ok ? '' : L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting failed. Try again.');
		if (res.status) await refreshAll();
	}
</script>

<PageHeader title={data.year ? `Album ${data.year}` : 'Album'} subtitle={L('Alle foto’s van het jaar, van iedereen.', 'All photos of the year, from everybody.')}>
	{#snippet actions()}
		{#if data.year}<button type="button" onclick={() => setForm.open()} class="on-field"><ImagePlus size={18} aria-hidden="true" /> {L('Foto’s toevoegen', 'Add photos')}</button>{/if}
		{#if data.posts.length + data.sets.length > 0}
			<a href={resolve('api/album/download')} download class="on-field"><Download size={18} aria-hidden="true" /> {L('Alles downloaden', 'Download all')}</a>
		{/if}
	{/snippet}
</PageHeader>

{#if data.posts.length + data.sets.length === 0}
	<div class="card p-6 text-center">
		<p class="text-4xl" aria-hidden="true">📸</p>
		<h2 class="mt-2 text-xl font-extrabold">{L('Het album is nog leeg', 'The album is still empty')}</h2>
		<p class="mt-1 text-gray-700">{L('Elke foto die iemand logt, komt hier te staan. Je kunt ook foto’s van een feest of weekend toevoegen.', 'Every photo that somebody logs will appear here. You can also add photos of a party or weekend.')}</p>
	</div>
{:else}
	<div class="space-y-6">
		{#if memory}
			{const [s] = $derived(postStories(memory.posts[0], ''))}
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

		{#each sets as set (set.id)}
			{const items = $derived(setStories(set, ''))}
			<section class="card p-4" aria-labelledby="set-{set.id}">
				<h2 id="set-{set.id}" class="break-words text-xl font-extrabold">{set.title}</h2>
				<p class="text-gray-600">{fullDay(set.takenOn)}, {photoCount(items.length)}{#if set.person}, {L('van', 'by')} {set.person.name}{/if}</p>
				{#if set.text}<p class="mt-2 whitespace-pre-line break-words">{set.text}</p>{/if}
				{#if items.length > 0}
					<ul class="mt-3 grid grid-cols-3 gap-1">
						{#each items.slice(0, PREVIEW) as s, i (s.src)}
							{const more = $derived(i === PREVIEW - 1 ? items.length - PREVIEW : 0)}
							<li>
								<button type="button" class="photo" onclick={() => setViewer.play([set.id], s.photo)} aria-label={more > 0 ? L(`${s.alt} en nog ${more}`, `${s.alt} and ${more} more`) : s.alt}>
									<img src={s.small} alt="" loading="lazy" decoding="async" width="360" height="360" />
									{#if more > 0}<b aria-hidden="true">+{more}</b>{:else}<TalkCount {...set.photos[i]} />{/if}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
				<button type="button" onclick={() => setForm.open(set)} class="mt-2 min-h-11 font-semibold underline underline-offset-4">{set.editable ? L('Foto’s toevoegen, verwijderen of wijzigen', 'Add, delete or edit photos') : set.photos.some((p) => p.removable) ? L('Jouw foto’s toevoegen of verwijderen', 'Add or delete your photos') : L('Jouw foto’s toevoegen', 'Add your photos')}</button>
			</section>
		{/each}

		{#each months as [month, items] (month)}
			<section>
				<h2 class="mb-2 text-xl font-extrabold first-letter:uppercase">{monthName(month)}</h2>
				<ul class="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-5">
					{#each items as s (s.src)}
						<li>
							<button type="button" class="photo" onclick={() => viewer.play(shown.map((p) => p.id), s.photo)}>
								<img src={s.small} alt="{s.alt}, {s.when}" loading="lazy" decoding="async" width="360" height="360" />
								{#if posts.get(s.id)?.votedOut}<span class="out">{L('Telt niet', 'Not counted')}</span>{:else}<TalkCount {...posts.get(s.id)!} />{/if}
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			{#if sets.length === 0}<p class="card p-6 text-gray-700">{loved ? L('Nog niemand heeft op deze foto’s gereageerd.', 'Nobody has reacted to these photos yet.') : L('Hier zijn nog geen foto’s van.', 'There are no photos of this yet.')}</p>{/if}
		{/each}

		{#if stories.length > limit}
			<button type="button" class="btn btn-quiet w-full" onclick={() => (limit += PAGE)}>{L('Meer laten zien', 'Show more')} ({stories.length - limit})</button>
		{/if}
	</div>
{/if}

<SetForm bind:this={setForm} />
<EntrySheet bind:this={sheet} />

<StoryViewer bind:this={setViewer} stories={allSetStories} onseen={() => {}} album>
	{#snippet reactions(story)}
		{const set = $derived(data.sets.find((s) => s.id === story.id))}
		{const photo = $derived(set?.photos.find((p) => p.v === story.photo))}
		{#if set?.text}<p class="max-h-24 overflow-y-auto whitespace-pre-line break-words">{set.text}</p>{/if}
		{#if photo?.removable}
			<button type="button" class="min-h-11 underline underline-offset-4" onclick={() => removeSetPhoto(story.id, story.photo)}>{L('Deze foto verwijderen', 'Delete this photo')}</button>
			{#if error}<p role="alert" class="font-semibold text-gold">{error}</p>{/if}
		{/if}
		{#if photo}
			<!-- What you were writing belongs to this photo, not to the next one of the set -->
			{#key photo.v}<PhotoTalk path="album/sets/{story.id}/photo/{photo.v}" reactions={photo.reactions} replies={photo.replies} own={photo.own} name={photo.person?.name ?? null} personId={data.personId} dark />{/key}
		{/if}
	{/snippet}
</StoryViewer>

<StoryViewer bind:this={viewer} {stories} onseen={() => {}} album>
	{#snippet reactions(story)}
		{const post = $derived(posts.get(story.id))}
		{#if post}
			{#if post.own && post.votable}
				<div class="flex flex-wrap gap-x-5">
					{#if post.photos.length > 1}<button type="button" class="min-h-11 underline underline-offset-4" onclick={() => removePhoto(post.id, story.photo)}>{L('Deze foto verwijderen', 'Delete this photo')}</button>{/if}
					<button type="button" class="min-h-11 underline underline-offset-4" onclick={() => sheet.open({ id: post.id, photos: post.photos, title: postTitle(post), day: day(post.entryDate) })}>{post.photos.length > 1 ? L('Meer wijzigen', 'Change more') : L('Foto’s toevoegen of verwijderen', 'Add or delete photos')}</button>
				</div>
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
	.photo b {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgb(5 20 14 / 0.6);
		color: #fff;
		font-size: 1.5rem;
	}
	.photo .out {
		position: absolute;
		inset: auto 0 0;
		padding: 0.15rem;
		background: var(--color-alert);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 700;
	}
</style>
