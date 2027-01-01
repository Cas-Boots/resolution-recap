<script lang="ts">
	import { formatDay } from '#lib/dates.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { onMount, tick } from 'svelte';
	import { searchGames, similarGames, withCatalogue } from '#lib/boardGames.ts';
	import { indexGames, parseChat, readMessage, selectMessages, type ChatMessage } from '#lib/whatsapp.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import type { PageData } from './$types';
	import ChatImport from './ChatImport.svelte';
	import Faces from './Faces.svelte';
	import GameEditor from './GameEditor.svelte';
	import PlayForm from './PlayForm.svelte';
	import { send } from './send';
	import { getWaiting, sendWaiting } from './waiting.svelte';
	import { refreshAll } from '$app/navigation';
	import { localDateString } from '#lib/seasonRules.ts';

	let { data }: { data: PageData } = $props();

	const PAGE = 20;
	type Tab = 'plays' | 'games' | 'people';
	let tab = $state<Tab>('plays');
	let editingId = $state<number | null>(null);
	let openGame = $state<number | null>(null);
	let filter = $state('');
	let sort = $state<'count' | 'name'>('count');
	let shown = $state(PAGE);
	let filling = $state(false);
	let message = $state('');
	let error = $state('');
	let top: HTMLElement;

	const years = $derived([...new Set([data.today.slice(0, 4), ...data.plays.map((p) => p.date.slice(0, 4))])].sort().reverse());
	let chosenYear = $state<string | null>(null);
	const year = $derived(chosenYear && years.includes(chosenYear) ? chosenYear : data.today.slice(0, 4));
	const plays = $derived(data.plays.filter((p) => p.date.startsWith(year)));
	const days = $derived([...Map.groupBy(plays.slice(0, shown), (p) => p.date)]);
	const editing = $derived(data.plays.find((p) => p.id === editingId));

	const sum = (list: PageData['plays']) => list.reduce((total, p) => total + p.times, 0);
	function withCounts(list: PageData['plays']) {
		const counts = new Map<number, number>();
		for (const p of list) counts.set(p.gameId, (counts.get(p.gameId) ?? 0) + p.times);
		return data.games.map((g) => ({ ...g, count: counts.get(g.id) ?? 0 }));
	}
	// Without plays left it is not in the list; the server still knows the name
	const games = $derived(withCounts(data.plays).filter((g) => g.count > 0));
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
				const favourite = withCounts(own).sort((a, b) => b.count - a.count)[0];
				return { ...person, count: sum(own), different: new Set(own.map((p) => p.gameId)).size, favourite: favourite?.count > 0 ? favourite : null };
			})
			.filter((p) => p.active || p.count > 0)
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
	);

	const gameName = (id: number) => data.games.find((g) => g.id === id)?.name ?? '?';
	const names = (ids: number[]) => data.people.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');
	const formatDate = (date: string) => formatDay(new Date(`${date}T12:00:00`), getDateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
	const playCount = (n: number) => `${n} ${n === 1 ? L('ronde', 'round') : L('rondes', 'rounds')}`;
	const gameCount = (n: number) => `${n} ${n === 1 ? L('spel', 'game') : L('spellen', 'games')}`;

	// Messages from WhatsApp, one by one in the form. Kept for when the phone closes the page meanwhile.
	const CHAT = 'boardgames-chat';
	// Selected once: going through a whole chat again after every play would be slow
	let found = $state.raw<ChatMessage[]>([]);
	let handled = $state<string[]>([]);
	const messageId = (m: { key: string | null }) => m.key ?? 'loose';
	const gameIndex = $derived(indexGames(withCatalogue(games)));
	// A function for the event handlers: Svelte 5.46 stops updating this $derived when they read it right after a change
	function toDo() {
		const before = new Set([...data.messagesDone, ...handled]);
		return found.filter((m) => !before.has(messageId(m)));
	}
	const queue = $derived(toDo());
	const activePeople = $derived(data.people.filter((p) => p.active));
	const current = $derived(
		queue[0] && {
			message: queue[0],
			proposal: readMessage(queue[0], activePeople, gameIndex),
			position: queue.length === 1 ? L('Laatste bericht', 'Last message') : L(`Nog ${queue.length} berichten`, `${queue.length} messages left`)
		}
	);

	onMount(() => {
		const wake = () => {
			if (document.hidden) return;
			void sendWaiting();
			// Left open overnight: "today" is another day now
			if (localDateString() !== data.today) void refreshAll().catch(() => {});
		};
		void sendWaiting();
		document.addEventListener('visibilitychange', wake);
		addEventListener('online', wake);
		return () => {
			document.removeEventListener('visibilitychange', wake);
			removeEventListener('online', wake);
		};
	});
	onMount(() => {
		try {
			const text = sessionStorage.getItem(CHAT);
			if (text) setChat(text);
		} catch {
			// Private mode: nothing was kept
		}
	});
	/** Gives the number of photos without text. */
	function setChat(text: string): number {
		const { messages, photos } = parseChat(text, data.today);
		found = selectMessages(messages, gameIndex, data.seasonYear);
		handled = [];
		try {
			if (text) sessionStorage.setItem(CHAT, text);
			else sessionStorage.removeItem(CHAT);
		} catch {
			// Too long to keep: it still works until the page closes
		}
		return photos;
	}
	function readChat(text: string): string | null {
		const photos = setChat(text);
		if (toDo().length > 0) {
			done(photos > 0 ? L(`${photos} ${photos === 1 ? 'foto' : 'foto’s'} zonder tekst kan ik niet lezen. Kijk die zelf na.`, `${photos} ${photos === 1 ? 'photo' : 'photos'} without text can’t be read. Check those yourself.`) : '');
			return null;
		}
		const nothing = found.length > 0 ? L('Deze berichten heb je al gehad.', 'You already did these messages.') : L('Hier staan geen berichten over spellen in.', 'There are no messages about games in this.');
		setChat('');
		return nothing;
	}
	function messageDone(id: string) {
		handled = [...handled, id];
		void tick().then(() => top.scrollIntoView()); // the next message is above the button
		if (toDo().length > 0) return;
		try {
			sessionStorage.removeItem(CHAT);
		} catch {
			// Nothing was kept
		}
	}
	async function skip() {
		const key = current!.message.key;
		const id = messageId(current!.message);
		if (key && (await send({ action: 'message', key, done: true })).status !== 200) {
			error = L('Dat is niet gelukt. Probeer het opnieuw.', 'That didn’t work. Try again.');
			return;
		}
		messageDone(id);
		done(L('Overgeslagen.', 'Skipped.'), async () => {
			handled = handled.filter((h) => h !== id);
			return !key || (await send({ action: 'message', key, done: false })).status === 200;
		});
	}

	// Doubles that slipped through
	const known = $derived(new Set(data.distinct.map((d) => `${d.a}-${d.b}`)));
	const doubles = $derived(similarGames(games).filter(([a, b]) => !known.has(`${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`)));
	async function judge(body: object, text: string) {
		if ((await send(body)).status === 200) done(text);
		else error = L('Dat is niet gelukt. Probeer het opnieuw.', 'That didn’t work. Try again.');
	}
	type Game = (typeof games)[number];
	function merge(keep: Game, drop: Game) {
		if (!confirm(L(`Alle rondes van ${drop.name} omzetten naar ${keep.name}? Dit kun je niet terugdraaien.`, `Change all rounds of ${drop.name} to ${keep.name}? You can’t undo this.`))) return;
		void judge({ action: 'merge', id: drop.id, into: keep.id }, L(`${drop.name} telt nu als ${keep.name}.`, `${drop.name} now counts as ${keep.name}.`));
	}

	function facts(gameId: number) {
		const own = plays.filter((p) => p.gameId === gameId);
		const players = data.people
			.map((p) => ({ ...p, count: sum(own.filter((play) => play.people.includes(p.id))) }))
			.filter((p) => p.count > 0)
			.sort((a, b) => b.count - a.count);
		const first = own.at(-1)!.date;
		return {
			players,
			when: first === own[0].date ? formatDate(first) : L(`Eerste keer ${formatDate(first)}, laatste keer ${formatDate(own[0].date)}`, `First on ${formatDate(first)}, last on ${formatDate(own[0].date)}`)
		};
	}

	// For making the quiz in a spreadsheet. Semicolons and the BOM are what a Dutch Excel expects.
	function download() {
		const cell = (value: string | number) => `"${String(value).replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
		const header = [L('Datum', 'Date'), L('Spel', 'Game'), L('Aantal', 'Times'), ...people.map((p) => p.name)];
		const rows = plays.map((p) => [p.date, gameName(p.gameId), p.times, ...people.map((person) => (p.people.includes(person.id) ? p.times : 0))]);
		const url = URL.createObjectURL(new Blob(['\ufeff' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = `bordspellen-${year}.csv`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}

	let undo = $state.raw<(() => Promise<boolean>) | null>(null);
	// It covers the bottom of the page, so it goes away by itself
	$effect(() => {
		if (!message) return;
		const timer = setTimeout(() => { message = ''; undo = null; }, undo ? 12_000 : 6_000);
		return () => clearTimeout(timer);
	});
	// Starting on the next round: the message about the last one is in the way
	$effect(() => {
		if (!filling || current) return;
		message = '';
		undo = null;
	});
	async function undoLast() {
		const action = undo!;
		undo = null;
		if (await action()) done(L('Teruggedraaid.', 'Undone.'));
		else error = L('Terugdraaien is niet gelukt.', 'Undoing didn’t work.');
	}

	function done(text: string, undoing?: () => Promise<boolean>) {
		message = text;
		undo = undoing ?? null;
		error = '';
		editingId = null;
		openGame = null;
	}
	function edit(id: number) {
		message = '';
		undo = null;
		editingId = id;
		top.scrollIntoView();
	}
	async function remove(play: PageData['plays'][number]) {
		const what = `${gameName(play.gameId)}, ${formatDate(play.date)}`;
		if ((await send({ action: 'delete', ids: [play.id] })).status === 200) {
			done(L(`Verwijderd: ${what}.`, `Deleted: ${what}.`), async () => (await send({ action: 'restore', ids: [play.id] })).status === 200);
		}
		else error = L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting didn’t work. Try again.');
	}
</script>

<!-- While filling something in, the form gets the whole screen -->
{#if !filling || tab !== 'plays'}
<PageHeader title={L('Bordspellen', 'Board games')} subtitle={L('Alleen jij ziet dit.', 'Only you see this.')} seasonMenu={false}>
	{#snippet actions()}
		{#if years.length > 1}
			<select aria-label={L('Jaar', 'Year')} value={year} onchange={(e) => { chosenYear = e.currentTarget.value; shown = PAGE; }} class="min-h-11 rounded-lg px-3 font-semibold">
				{#each years as y (y)}<option value={y}>{y}</option>{/each}
			</select>
		{/if}
	{/snippet}
</PageHeader>
{:else}
	<h1 class="sr-only">{L('Bordspellen', 'Board games')}</h1>
{/if}

<div bind:this={top} class="scroll-mt-4 space-y-5">
	{#if !filling || tab !== 'plays'}
		<Tabs
			label={L('Bordspellen', 'Board games')}
			active={tab}
			onselect={(id: Tab) => { tab = id; message = ''; undo = null; error = ''; }}
			tabs={[
				{ id: 'plays', label: L('Invoeren', 'Add') },
				{ id: 'games', label: L('Alle spellen', 'All games') },
				{ id: 'people', label: L('Per persoon', 'Per person') }
			]}
		/>
	{/if}
	<p role="alert" class="empty:hidden font-medium text-danger-700">{error}</p>

	{#if tab === 'plays'}
		{#key editing?.id ?? (current && messageId(current.message))}
			<PlayForm
				bind:filling
				{data}
				{games}
				{editing}
				message={editing ? undefined : current}
				{formatDate}
				ondone={(text, undoing, saved) => {
					if (!saved) return done(text, undoing);
					const id = messageId(saved);
					messageDone(id);
					done(text, undoing && (() => { handled = handled.filter((h) => h !== id); return undoing(); }));
				}}
				onsaved={(date) => (chosenYear = date.slice(0, 4))}
				onskip={current && !editing ? skip : undefined}
				oncancel={editing ? () => (editingId = null) : undefined}
				ondelete={editing ? () => remove(editing) : undefined}
			/>
		{/key}
		{#if current && !editing}
			<button type="button" class="btn w-full border-2 border-gray-300" onclick={() => { setChat(''); done(L('Gestopt. Lees de chat opnieuw in om verder te gaan waar je was.', 'Stopped. Read the chat again to go on where you were.')); }}>{L('Stoppen met deze berichten', 'Stop with these messages')}</button>
		{/if}
		{#if getWaiting().length > 0 && !filling}
			<p class="rounded-lg bg-gold-50 px-3 py-2.5 font-medium text-gold-800">{getWaiting().length === 1 ? L('Eén invoer wacht op internet.', 'One entry is waiting for a connection.') : L(`${getWaiting().length} keer invoer wacht op internet.`, `${getWaiting().length} entries are waiting for a connection.`)}</p>
		{/if}
		{#if plays.length > 0 && !filling}
			<section>
				<h2 class="text-lg font-bold">{L(`Ingevoerd voor ${year}`, `Added for ${year}`)}</h2>
				<p class="text-gray-600">{playCount(sum(plays))}, {gameCount(gamesThisYear.length)}</p>
				{#each days as [day, list] (day)}
					<h3 class="mb-1 mt-4 font-semibold text-gray-600">{day === data.today ? L('Vandaag', 'Today') : formatDate(day)}</h3>
					<ul class="card divide-y">
						{#each list as play (play.id)}
							<li class="flex items-center gap-2 py-2 pl-4 pr-2">
								<div class="min-w-0 flex-1">
									<h4 class="break-words font-semibold">{gameName(play.gameId)}{#if play.times > 1}<span class="font-normal text-gray-600">, {playCount(play.times)}</span>{/if}</h4>
									<p class="mt-1 flex items-center gap-2 text-sm text-gray-600"><Faces people={data.people.filter((p) => play.people.includes(p.id))} /> <span class="min-w-0">{play.people.length === activePeople.length && activePeople.length > 2 ? L('Iedereen', 'Everybody') : names(play.people)}</span></p>
								</div>
								<button type="button" class="min-h-11 px-2 text-sm font-semibold text-brand-700" aria-label={L(`${gameName(play.gameId)} wijzigen`, `Edit ${gameName(play.gameId)}`)} onclick={() => edit(play.id)}>{L('Wijzigen', 'Edit')}</button>
							</li>
						{/each}
					</ul>
				{/each}
				{#if plays.length > shown}<button type="button" class="btn btn-quiet mt-3 w-full" onclick={() => (shown += 50)}>{L('Meer tonen', 'Show more')}</button>{/if}
			</section>
		{/if}
		{#if !filling}<ChatImport onread={readChat} />{/if}
	{:else if tab === 'games'}
		{#if gamesThisYear.length === 0}
			<p class="card p-5 text-gray-700">{L('Er staan nog geen spellen in. Ze komen hier vanzelf als je een ronde opslaat.', 'There are no games yet. They appear here when you save a round.')}</p>
		{:else}
			{#each doubles as [keep, drop] (`${keep.id}-${drop.id}`)}
				<section class="rounded-lg bg-gold-50 p-4 text-gold-800">
					<h2 class="font-bold">{L('Is dit hetzelfde spel?', 'Is this the same game?')}</h2>
					<p>{keep.name} ({keep.count}×) {L('en', 'and')} {drop.name} ({drop.count}×)</p>
					<div class="mt-3 flex flex-wrap gap-2">
						<button type="button" class="btn btn-solid" onclick={() => merge(keep, drop)}>{L(`Ja, noem het ${keep.name}`, `Yes, call it ${keep.name}`)}</button>
						<button type="button" class="btn btn-quiet" onclick={() => judge({ action: 'distinct', a: keep.id, b: drop.id }, L('Onthouden: dit zijn twee spellen.', 'Noted: these are two games.'))}>{L('Nee, twee spellen', 'No, two games')}</button>
					</div>
				</section>
			{/each}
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
						{#if openGame === game.id}<GameEditor {game} {games} facts={facts(game.id)} ondone={done} />{/if}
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
					<span class="grid w-12 shrink-0 place-items-center text-3xl"><Avatar name={person.name} emoji={person.emoji} size="3rem" /></span>
					<span class="min-w-0 flex-1 break-words"><span class="font-semibold">{person.name}</span>{#if person.favourite}<span class="block text-sm text-gray-600">{L('meest', 'most')} {person.favourite.name}, {person.favourite.count}×</span>{/if}</span>
					<span class="text-right"><span class="block font-bold">{playCount(person.count)}</span><span class="block text-sm text-gray-600">{gameCount(person.different)}</span></span>
				</li>
			{/each}
		</ul>
		{#if plays.length > 0}<button type="button" class="btn w-full border-2 border-gray-300" onclick={download}>{L(`Rondes van ${year} naar Excel`, `Rounds of ${year} to Excel`)}</button>{/if}
	{/if}
</div>

<!-- At the bottom, in reach of the thumb and in view wherever you are on the page -->
<div role="status" class="pointer-events-none fixed inset-x-0 {filling && tab === 'plays' ? 'bottom-20' : 'bottom-0'} z-40 mx-auto max-w-4xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
	{#if message}
		<div class="pointer-events-auto flex min-h-14 items-center gap-2 rounded-lg bg-field py-1 pl-4 pr-1 font-medium text-white shadow-lg">
			<span class="min-w-0 flex-1 break-words py-2">{message}</span>
			{#if undo}<button type="button" class="min-h-11 shrink-0 px-3 font-bold underline underline-offset-4" onclick={undoLast}>{L('Terugdraaien', 'Undo')}</button>{/if}
			<button type="button" class="h-11 w-11 shrink-0 text-xl" aria-label={L('Melding sluiten', 'Close message')} onclick={() => { message = ''; undo = null; }}>×</button>
		</div>
	{/if}
</div>
