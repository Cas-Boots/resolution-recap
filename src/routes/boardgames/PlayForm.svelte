<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Check, Plus } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { favouriteGames, gameKey, MAX_TIMES, withCatalogue, type GameOption } from '#lib/boardGames.ts';
	import { localDateString } from '#lib/seasonRules.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import type { ChatMessage, Proposal } from '#lib/whatsapp.ts';
	import type { PageData } from './$types';
	import Faces from './Faces.svelte';
	import GamePicker from './GamePicker.svelte';
	import { send } from './send';
	import { forget, keepForLater, type NewRounds } from './waiting.svelte';

	interface Props {
		data: PageData;
		games: (GameOption & { id: number })[];
		/** The play to change; without it the form adds new ones */
		editing?: PageData['plays'][number];
		/** A WhatsApp message with what it seems to say, to check and save */
		message?: { message: ChatMessage; proposal: Proposal; position: string };
		formatDate: (date: string) => string;
		/** `undo` is missing when there is nothing to bring back */
		ondone: (text: string, undo?: () => Promise<boolean>, message?: ChatMessage) => void;
		/** The day of a round that was just saved */
		onsaved?: (date: string) => void;
		onskip?: () => void;
		oncancel?: () => void;
		ondelete?: () => void;
		/** True while something is being filled in: the page then leaves out everything else */
		filling?: boolean;
	}
	let { data, games, editing, message, formatDate, ondone, onsaved, onskip, oncancel, ondelete, filling = $bindable(false) }: Props = $props();

	const newToken = () => crypto.getRandomValues(new Uint32Array(2)).reduce((text, n) => text + n.toString(36).slice(0, 6), '');
	const gameName = (id: number) => games.find((g) => g.id === id)?.name ?? '?';

	// The parent makes a new form for another play
	// Null is today, whatever day that is by the time it is saved
	// svelte-ignore state_referenced_locally
	let day = $state<string | null>(editing?.date ?? message?.proposal.date ?? null);
	const date = $derived(day ?? data.today);
	// svelte-ignore state_referenced_locally
	let people = $state<number[]>([...(editing?.people ?? message?.proposal.people ?? [])]);
	// svelte-ignore state_referenced_locally
	let chosen = $state<{ name: string; times: number }[]>(editing ? [{ name: gameName(editing.gameId), times: editing.times }] : (message?.proposal.games.map((g) => ({ ...g })) ?? []));
	// Sent along when adding, so trying again after a lost answer does not save it twice
	let token = newToken();
	let busy = $state(false);
	let error = $state('');
	let adding = $state(false);
	let card: HTMLElement | undefined = $state();

	// Two screens: which game, and then who and when
	const choosing = $derived(chosen.length === 0 || adding);
	$effect(() => {
		filling = !choosing || adding || !!editing || !!message;
	});

	// Looking something up in WhatsApp must not cost what was filled in already
	const DRAFT = 'boardgames-draft';
	let restored = $state(false);
	onMount(() => {
		if (editing || message) return;
		try {
			const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
			if (draft && Date.now() - draft.at < 12 * 3_600_000) {
				chosen = draft.chosen;
				day = draft.day ?? null;
				people = draft.people.filter((id: number) => data.people.some((p) => p.id === id));
			}
		} catch {
			// No draft then
		}
		restored = true;
	});
	$effect(() => {
		const draft = JSON.stringify({ day, people, chosen, at: Date.now() });
		if (!restored) return;
		try {
			if (people.length > 0 || chosen.length > 0) sessionStorage.setItem(DRAFT, draft);
			else sessionStorage.removeItem(DRAFT);
		} catch {
			// Private mode: no draft then
		}
	});

	const selectable = $derived(data.people.filter((p) => p.active || editing?.people.includes(p.id)));

	const options = $derived(withCatalogue(games));
	const tiles = $derived(favouriteGames(games, data.plays.slice(0, 50).map((p) => gameName(p.gameId))).filter((g) => !chosen.some((c) => c.name === g.name)));
	const last = $derived(data.plays.toSorted((a, b) => b.id - a.id)[0]?.people.filter((id) => selectable.some((p) => p.id === id)) ?? []);
	const yesterday = $derived.by(() => {
		const [y, m, d] = data.today.split('-').map(Number);
		return localDateString(new Date(y, m - 1, d - 1));
	});

	// Two people often send the same game, sometimes after midnight
	const doubles = $derived(
		editing ? [] : data.plays.filter(
			(p) =>
				Math.abs(Date.parse(p.date) - Date.parse(date)) <= 86_400_000 &&
				p.people.some((id) => people.includes(id)) &&
				chosen.some((c) => c.name === gameName(p.gameId))
		)
	);
	const otherDay = $derived(date !== data.today && date !== yesterday);
	const names = (ids: number[]) => data.people.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');

	// The back button of the phone goes back one screen, not off the page
	let pushed = 0;
	const form = newToken(); // steps from before a reload are not ours
	function forward() {
		void goto('', { shallow: true, state: { boardGameStep: { form, step: pushed + 1 } } });
		pushed++;
	}
	function backTo(step: number) {
		const steps = pushed - step;
		if (steps <= 0) return;
		pushed = step;
		history.go(-steps);
	}
	onMount(() => {
		// After the click that opened it, so the router is ready
		if (editing) forward();
	});
	// Not an $effect on page.state: it also changes when going forward
	function onpopstate() {
		const at = page.state.boardGameStep;
		const step = at?.form === form ? at.step : 0;
		if (step >= pushed) return;
		pushed = step;
		if (adding) void show(false);
		else if (editing) oncancel?.();
		else {
			chosen = [];
			void show(false);
		}
	}

	async function show(add: boolean) {
		adding = add;
		await tick();
		// Starts the new screen at the top, also for a screen reader, without opening the keyboard
		card?.focus({ preventScroll: true });
		card?.scrollIntoView();
	}
	function addAnother() {
		forward();
		void show(true);
	}
	function stopAdding() {
		if (pushed > 0) backTo(pushed - 1);
		void show(false);
	}
	function pick(name: string) {
		if (adding) stopAdding();
		else if (!message) forward();
		if (editing) chosen = [{ name, times: chosen[0]?.times ?? 1 }];
		else if (!chosen.some((c) => gameKey(c.name) === gameKey(name))) chosen = [...chosen, { name, times: 1 }];
		void show(false);
	}
	function drop(name: string) {
		chosen = chosen.filter((c) => c.name !== name);
		if (chosen.length > 0) return;
		backTo(0);
		void show(false);
	}
	function togglePerson(id: number) {
		people = people.includes(id) ? people.filter((p) => p !== id) : [...people, id];
	}
	const everybody = $derived(selectable.every((p) => people.includes(p.id)));

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !ready) return;
		busy = true;
		error = '';
		// Saving refreshes the page, and then the props are about the next message
		const saved = message?.message;
		const key = saved?.key ?? token;
		const finish = ondone;
		const savedOn = onsaved;
		const wasEditing = !!editing;
		const round: NewRounds = { action: 'add', date, people: [...people], games: chosen.map((c) => ({ ...c })), message: key };
		const on = date;
		const { status, ids } = await send(editing ? { action: 'update', id: editing.id, date, people, game: chosen[0] } : round);
		busy = false;
		const waits = status === 0 && !wasEditing && keepForLater(round);
		if (status !== 200 && !waits) {
			error = status === 0 ? L('Geen verbinding. Wat je invulde blijft staan.', 'No connection. What you filled in stays here.') : L('Opslaan is niet gelukt. Controleer de datum en probeer het opnieuw.', 'Saving didn’t work. Check the date and try again.');
			return;
		}
		const what = chosen.map((c) => c.name).join(', ');
		// The date stays: messages are usually worked through day by day
		chosen = [];
		people = [];
		token = newToken();
		backTo(0);
		savedOn?.(on);
		if (waits) finish(L(`${what} bewaard. Wordt verstuurd zodra je internet hebt.`, `${what} kept. Will be sent once you are online.`), async () => forget(key), saved);
		else if (wasEditing) finish(L('Gewijzigd.', 'Changed.'));
		else finish(L(`${what} opgeslagen.`, `${what} saved.`), ids.length === 0 ? undefined : async () => {
			if (saved?.key) await send({ action: 'message', key, done: false });
			return (await send({ action: 'delete', ids })).status === 200;
		}, saved);
	}

	const ready = $derived(!!date && date <= data.today && people.length > 0 && chosen.length > 0);
	const rounds = $derived(chosen.reduce((total, c) => total + c.times, 0));
	const missing = $derived(
		people.length === 0 ? L('Tik aan wie er meededen', 'Tap who played') : !ready ? L('Kies een datum tot en met vandaag', 'Choose a date up to today') : ''
	);
</script>


<!-- SvelteKit puts page.state right just after this event -->
<svelte:window onpopstate={() => setTimeout(onpopstate)} />

<form bind:this={card} onsubmit={save} tabindex="-1" style="outline: none !important" class="card screen scroll-mt-[calc(4rem+env(safe-area-inset-top))]">
	<div class="space-y-5 p-4 pb-5 sm:p-6">
		{#if editing || message || !choosing}
		<div class="space-y-3">
			{#if editing || message}<h2 class="font-bold text-gray-600">{editing ? L('Ronde wijzigen', 'Change round') : message?.position}</h2>{/if}
			{#if message}
				<blockquote class="rounded-lg bg-gray-50 px-3 py-2.5">
					{#if message.message.sender}<p class="text-sm font-semibold text-gray-600">{message.message.sender}{#if message.message.date}, {formatDate(message.message.date)}{/if}</p>{/if}
					<p class="max-h-40 overflow-y-auto whitespace-pre-line break-words">{message.message.text}</p>
				</blockquote>
			{/if}
			{#if !choosing}
				<ul class="divide-y">
					{#each chosen as game (game.name)}
						<li class="py-2 first:pt-0">
							<div class="flex items-center gap-2">
								<h2 class="min-w-0 flex-1 break-words text-2xl font-extrabold">{game.name}</h2>
								{#if chosen.length > 1}
									<button type="button" class="link" aria-label={L(`${game.name} weghalen`, `Remove ${game.name}`)} onclick={() => drop(game.name)}>{L('Weghalen', 'Remove')}</button>
								{:else}
									<button type="button" class="link" onclick={() => (editing ? addAnother() : drop(game.name))}>{L('Ander spel', 'Other game')}</button>
								{/if}
							</div>
							<div class="mt-1 flex items-center gap-2" role="group" aria-label={L(`Rondes ${game.name}`, `Rounds of ${game.name}`)}>
								<button type="button" class="step" disabled={game.times <= 1} aria-label={L('Een ronde minder', 'One round less')} onclick={() => game.times--}>−</button>
								<span class="w-24 text-center text-lg font-bold" aria-live="polite">{game.times} {game.times === 1 ? L('ronde', 'round') : L('rondes', 'rounds')}</span>
								<button type="button" class="step" disabled={game.times >= MAX_TIMES} aria-label={L('Een ronde meer', 'One round more')} onclick={() => game.times++}>+</button>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{/if}

		{#if choosing}
			<div>
				<GamePicker games={options} label={adding && !editing ? L('Welk spel nog meer?', 'Which other game?') : L('Welk spel is er gespeeld?', 'Which game was played?')} allowNew onpick={pick}>
					<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
						{#each tiles as game (game.name)}
							<button type="button" class="tile" onclick={() => pick(game.name)}>
								<span class="line-clamp-2 break-words">{game.name}</span>
							</button>
						{/each}
					</div>
					<p class="mt-3 text-gray-600">{L('Staat het er niet bij? Typ de naam hierboven.', 'Not here? Type the name above.')}</p>
				</GamePicker>
			</div>
		{:else}
			<div>
				<div class="flex items-center justify-between gap-2">
					<h3 id="who" class="text-lg font-bold">{L('Wie deden er mee?', 'Who played?')}</h3>
					<button type="button" class="link" aria-pressed={everybody} onclick={() => (people = everybody ? [] : selectable.map((p) => p.id))}>{everybody ? L('Niemand', 'Nobody') : L('Iedereen', 'Everybody')}</button>
				</div>
				<div role="group" aria-labelledby="who" class="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-6">
					{#each selectable as person (person.id)}
						<button type="button" class="tile person" aria-pressed={people.includes(person.id)} onclick={() => togglePerson(person.id)}>
							<span class="face"><Avatar name={person.name} emoji={person.emoji} size="3.25rem" /></span>
							<span class="name">{person.name}</span>
							{#if people.includes(person.id)}<span class="tick"><Check size={16} strokeWidth={3} aria-hidden="true" /></span>{/if}
						</button>
					{/each}
				</div>
				<!-- Stays when people are chosen, so nothing moves under the thumb -->
				{#if !editing && last.length > 1 && last.length < selectable.length}
					<button type="button" class="link mt-1 flex items-center gap-2" aria-label="{L('Zelfde als vorige keer', 'Same as last time')}: {names(last)}" onclick={() => (people = [...last])}>{L('Zelfde als vorige keer', 'Same as last time')} <Faces people={data.people.filter((p) => last.includes(p.id))} /></button>
				{/if}
			</div>

			<div>
				<h3 id="when" class="text-lg font-bold">{L('Wanneer?', 'When?')}</h3>
				<div role="group" aria-labelledby="when" class="mt-2 flex flex-wrap gap-1.5">
					<button type="button" class="chip day" aria-pressed={date === data.today} onclick={() => (day = null)}>{L('Vandaag', 'Today')}</button>
					<button type="button" class="chip day" aria-pressed={date === yesterday} onclick={() => (day = yesterday)}>{L('Gisteren', 'Yesterday')}</button>
					<!-- The phone's own calendar opens with one tap: the field lies invisibly on top -->
					<div class={['chip day other', { on: otherDay }]}>
						<span aria-hidden="true">{otherDay ? formatDate(date) : L('Andere dag', 'Other day')}</span>
						<input
							id="played-on"
							type="date"
							aria-label={L('Andere dag', 'Other day')}
							value={date}
							max={data.today}
							onchange={(e) => { if (e.currentTarget.value) day = e.currentTarget.value === data.today ? null : e.currentTarget.value; else e.currentTarget.value = date; }}
							onclick={(e) => {
								try {
									e.currentTarget.showPicker();
								} catch {
									// Older browsers open it by themselves
								}
							}}
						/>
					</div>
				</div>
			</div>

			{#if !editing}
				<button type="button" class="link !-mb-2 flex items-center gap-1" onclick={addAnother}><Plus size={18} aria-hidden="true" /> {L('Nog een spel met deze groep', 'Another game with this group')}</button>
			{/if}

			{#if doubles.length > 0}
				<div role="status" class="rounded-lg bg-gold-50 px-3 py-2.5 text-gold-800">
					<p class="font-bold">{L('Staat dit er al in?', 'Is this already in the list?')}</p>
					{#each doubles as play (play.id)}
						<p>{gameName(play.gameId)}, {formatDate(play.date)}, {L('met', 'with')} {names(play.people)}</p>
					{/each}
				</div>
			{/if}
			{#if ondelete}<button type="button" class="btn btn-danger w-full" disabled={busy} onclick={ondelete}>{L('Ronde verwijderen', 'Delete round')}</button>{/if}
		{/if}
	</div>

	<!-- Always the next step, always under the thumb -->
	{#if !choosing || onskip || oncancel || adding}
		<div class="bar">
			{#if error}<p role="alert" class="mb-2 font-medium text-danger-700">{error}</p>{/if}
			<div class="flex gap-2">
				{#if !choosing}
					<button type="submit" disabled={busy || !ready} class="btn h-14 min-w-0 flex-1 {onskip && doubles.length > 0 ? 'btn-quiet' : 'btn-solid'} {onskip || oncancel ? '' : 'text-lg'}">
						{busy ? L('Opslaan…', 'Saving…') : missing || (doubles.length > 0 ? L('Toch opslaan', 'Save anyway') : editing ? L('Opslaan', 'Save') : rounds === 1 ? L('Ronde opslaan', 'Save round') : L(`${rounds} rondes opslaan`, `Save ${rounds} rounds`)) + (date === data.today ? '' : `, ${date === yesterday ? L('gisteren', 'yesterday') : formatDate(date)}`)}
					</button>
				{/if}
				{#if adding}
					<button type="button" class="btn btn-quiet h-14 flex-1" onclick={stopAdding}>{L('Terug', 'Back')}</button>
				{:else}
					{#if onskip}<button type="button" class="btn h-14 {doubles.length > 0 ? 'btn-solid' : 'btn-quiet'} {doubles.length > 0 || choosing ? 'flex-1' : ''}" disabled={busy} onclick={onskip}>{L('Overslaan', 'Skip')}</button>{/if}
					{#if oncancel}<button type="button" class="btn btn-quiet h-14" onclick={() => { backTo(0); oncancel(); }}>{L('Annuleren', 'Cancel')}</button>{/if}
				{/if}
			</div>
		</div>
	{/if}
</form>

<style>
	/* Gets the focus when the screen changes, but is no control */
	.screen:focus {
		box-shadow: none; /* the outline is switched off inline: app.css sets it with !important */
	}
	.tile {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		min-height: 4.25rem;
		padding: 0.5rem;
		border: 2px solid var(--color-gray-200);
		border-radius: 0.75rem;
		font-weight: 650;
		line-height: 1.2;
		text-align: center;
		touch-action: manipulation;
	}
	.tile:active {
		background: var(--color-gray-100);
	}
	@media (hover: hover) {
		.tile:hover {
			border-color: var(--color-brand-400);
		}
	}
	.person {
		flex-direction: column;
		gap: 0.3rem;
		min-height: 5.5rem;
		padding-block: 0.4rem;
		font-size: 0.9375rem;
	}
	.name {
		max-width: 100%;
		overflow-wrap: break-word;
		hyphens: auto;
	}
	@media (max-width: 374px) {
		.person {
			padding-inline: 0.2rem;
			font-size: 0.8125rem;
		}
	}
	.face {
		display: grid;
		place-items: center;
		height: 3.25rem;
		font-size: 2.1rem;
		line-height: 1;
	}
	.tile[aria-pressed='true'],
	.chip.on {
		background: var(--color-solid);
		border-color: var(--color-solid);
		color: #fff;
	}
	.tick {
		position: absolute;
		top: 0.3rem;
		right: 0.3rem;
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 50%;
		background: #fff;
		color: #0b6b4a;
	}
	.step {
		width: 3rem;
		height: 3rem;
		border-radius: 0.5rem;
		background: var(--color-gray-100);
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1;
		touch-action: manipulation; /* two quick taps are two rounds, not a zoom */
	}
	.step:disabled {
		opacity: 0.4;
	}
	.link {
		min-height: 2.75rem;
		flex: none;
		max-width: 100%;
		color: var(--color-brand-700);
		font-weight: 600;
		text-align: left;
	}
	.chip.day {
		position: relative;
		padding-inline: 0.7rem;
		white-space: nowrap;
	}
	.day input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		font-size: 1rem;
		cursor: pointer;
	}
	.other:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 10;
		padding: 0.75rem 1rem max(0.75rem, env(safe-area-inset-bottom));
		border-top: 1px solid var(--color-gray-200);
		border-radius: 0 0 0.75rem 0.75rem;
		background: var(--color-surface);
	}
</style>
