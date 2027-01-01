<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tabs from '$lib/components/Tabs.svelte';
	import { searchGames } from '$lib/boardGames';
	import { getDateLocale, L } from '$lib/stores/locale.svelte';
	import type { PageData } from './$types';
	import GameEditor from './GameEditor.svelte';
	import PlayForm from './PlayForm.svelte';
	import { send } from './send';

	let { data }: { data: PageData } = $props();

	const PAGE = 20;
	type Tab = 'plays' | 'games' | 'people';
	let tab = $state<Tab>('plays');
	let editingId = $state<number | null>(null);
	let openGame = $state<number | null>(null);
	let filter = $state('');
	let sort = $state<'count' | 'name'>('count');
	let shown = $state(PAGE);
	let message = $state('');
	let error = $state('');
	let top: HTMLElement;

	const years = $derived([...new Set([data.today.slice(0, 4), ...data.plays.map((p) => p.date.slice(0, 4))])].sort().reverse());
	let chosenYear = $state<string | null>(null);
	const year = $derived(chosenYear && years.includes(chosenYear) ? chosenYear : (data.plays[0]?.date.slice(0, 4) ?? years[0]));
	const plays = $derived(data.plays.filter((p) => p.date.startsWith(year)));
	const editing = $derived(data.plays.find((p) => p.id === editingId));

	const sum = (list: PageData['plays']) => list.reduce((total, p) => total + p.times, 0);
	function withCounts(list: PageData['plays']) {
		const counts = new Map<number, number>();
		for (const p of list) counts.set(p.gameId, (counts.get(p.gameId) ?? 0) + p.times);
		return data.games.map((g) => ({ ...g, count: counts.get(g.id) ?? 0 }));
	}
	const games = $derived(withCounts(data.plays));
	const gamesThisYear = $derived(
		withCounts(plays)
			.filter((g) => g.count > 0)
			.sort((a, b) => (sort === 'count' ? b.count - a.count : 0) || a.name.localeCompare(b.name))
	);
	const visibleGames = $derived(filter.trim() ? searchGames(filter, gamesThisYear, 50).map((m) => m.game as (typeof gamesThisYear)[number]) : gamesThisYear);

	const people = $derived(
		data.people
			.map((person) => {
				const own = plays.filter((p) => p.people.includes(person.id));
				return { ...person, count: sum(own), different: new Set(own.map((p) => p.gameId)).size };
			})
			.filter((p) => p.active || p.count > 0)
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
	);

	const gameName = (id: number) => data.games.find((g) => g.id === id)?.name ?? '?';
	const names = (ids: number[]) => data.people.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');
	const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
	const playCount = (n: number) => `${n} ${n === 1 ? L('potje', 'play') : L('potjes', 'plays')}`;
	const gameCount = (n: number) => `${n} ${n === 1 ? L('spel', 'game') : L('spellen', 'games')}`;

	function done(text: string) {
		message = text;
		error = '';
		editingId = null;
		openGame = null;
	}
	function edit(id: number) {
		message = '';
		editingId = id;
		top.scrollIntoView();
	}
	async function remove(play: PageData['plays'][number]) {
		const what = `${gameName(play.gameId)}, ${formatDate(play.date)}`;
		if (!confirm(L(`Dit potje verwijderen? (${what})`, `Delete this play? (${what})`))) return;
		if ((await send({ action: 'delete', id: play.id })) === 200) done(L(`Verwijderd: ${what}.`, `Deleted: ${what}.`));
		else error = L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting didn’t work. Try again.');
	}
</script>

<PageHeader title={L('Bordspellen', 'Board games')} subtitle={L('Alleen jij ziet deze pagina.', 'Only you can see this page.')} seasonMenu={false}>
	{#snippet actions()}
		{#if years.length > 1}
			<select aria-label={L('Jaar', 'Year')} value={year} onchange={(e) => { chosenYear = e.currentTarget.value; shown = PAGE; }} class="min-h-11 rounded-lg px-3 font-semibold">
				{#each years as y (y)}<option value={y}>{y}</option>{/each}
			</select>
		{/if}
	{/snippet}
</PageHeader>

<div bind:this={top} class="scroll-mt-4 space-y-5">
	<Tabs
		label={L('Bordspellen', 'Board games')}
		active={tab}
		onselect={(id: Tab) => { tab = id; message = ''; error = ''; }}
		tabs={[
			{ id: 'plays', label: L('Potjes', 'Plays') },
			{ id: 'games', label: L('Spellen', 'Games') },
			{ id: 'people', label: L('Personen', 'People') }
		]}
	/>
	<p role="status" class="empty:hidden rounded-lg bg-brand-50 px-3 py-2.5 font-medium text-brand-800">{message}</p>
	<p role="alert" class="empty:hidden font-medium text-danger-700">{error}</p>

	{#if tab === 'plays'}
		{#key editing?.id}
			<PlayForm {data} {games} {editing} {formatDate} ondone={done} oncancel={editing ? () => (editingId = null) : undefined} />
		{/key}
		<section>
			<h2 class="mb-2 text-lg font-bold">{playCount(sum(plays))} {L('van', 'of')} {gameCount(gamesThisYear.length)} {L('in', 'in')} {year}</h2>
			{#if plays.length > 0}
				<ul class="card divide-y">
					{#each plays.slice(0, shown) as play (play.id)}
						<li class="flex items-center gap-1 py-2 pl-4 pr-2">
							<div class="min-w-0 flex-1">
								<h3 class="break-words font-semibold">{gameName(play.gameId)}{#if play.times > 1}&nbsp;<span class="text-brand-700">{play.times}×</span>{/if}</h3>
								<p class="text-sm text-gray-600">{formatDate(play.date)}, {names(play.people)}</p>
							</div>
							<button type="button" class="min-h-11 px-2 text-sm font-semibold text-brand-700" aria-label={L(`${gameName(play.gameId)} wijzigen`, `Edit ${gameName(play.gameId)}`)} onclick={() => edit(play.id)}>{L('Wijzig', 'Edit')}</button>
							<button type="button" class="min-h-11 px-2 text-sm font-semibold text-danger-700" aria-label={L(`${gameName(play.gameId)} verwijderen`, `Delete ${gameName(play.gameId)}`)} onclick={() => remove(play)}>{L('Wis', 'Delete')}</button>
						</li>
					{/each}
				</ul>
				{#if plays.length > shown}<button type="button" class="btn btn-quiet mt-3 w-full" onclick={() => (shown += 50)}>{L('Meer tonen', 'Show more')}</button>{/if}
			{/if}
		</section>
	{:else if tab === 'games'}
		{#if gamesThisYear.length === 0}
			<p class="card p-5 text-gray-700">{L('Er staan nog geen spellen in. Ze komen hier vanzelf als je een potje toevoegt.', 'There are no games yet. They appear here when you add a play.')}</p>
		{:else}
			<div class="flex flex-wrap gap-2">
				<input type="search" bind:value={filter} aria-label={L('Zoek een spel', 'Search a game')} placeholder={L('Zoek een spel', 'Search a game')} class="field" />
				<button type="button" class="chip" aria-pressed={sort === 'count'} onclick={() => (sort = 'count')}>{L('Meest gespeeld', 'Most played')}</button>
				<button type="button" class="chip" aria-pressed={sort === 'name'} onclick={() => (sort = 'name')}>A-Z</button>
			</div>
			<ul class="card divide-y overflow-hidden">
				{#each visibleGames as game (game.id)}
					<li>
						<button type="button" aria-expanded={openGame === game.id} onclick={() => (openGame = openGame === game.id ? null : game.id)} class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-gray-50">
							<span class="min-w-0 flex-1 break-words font-semibold">{game.name}</span>
							<span class="shrink-0 font-bold">{game.count}×</span>
						</button>
						{#if openGame === game.id}<GameEditor {game} {games} ondone={done} />{/if}
					</li>
				{:else}
					<li class="p-4 text-gray-700">{L('Geen spel gevonden.', 'No game found.')}</li>
				{/each}
			</ul>
			<p class="text-sm text-gray-600">{L('Tik op een spel om de naam te wijzigen of dubbele spellen samen te voegen.', 'Tap a game to change its name or merge doubles.')}</p>
		{/if}
	{:else}
		<ul class="card divide-y">
			{#each people as person (person.id)}
				<li class="flex items-center gap-3 px-4 py-3">
					<Avatar name={person.name} emoji={person.emoji} size="2rem" />
					<span class="min-w-0 flex-1 break-words font-semibold">{person.name}</span>
					<span class="text-right"><span class="block font-bold">{playCount(person.count)}</span><span class="block text-sm text-gray-600">{gameCount(person.different)}</span></span>
				</li>
			{/each}
		</ul>
	{/if}
</div>
