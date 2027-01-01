<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import { gameKey, MAX_TIMES, withCatalogue, type GameOption } from '$lib/boardGames';
	import { localDateString } from '$lib/seasonRules';
	import { L } from '$lib/stores/locale.svelte';
	import type { PageData } from './$types';
	import GamePicker from './GamePicker.svelte';
	import { send } from './send';

	interface Props {
		data: PageData;
		games: (GameOption & { id: number })[];
		/** The play to change; without it the form adds new ones */
		editing?: PageData['plays'][number];
		formatDate: (date: string) => string;
		ondone: (message: string) => void;
		oncancel?: () => void;
	}
	let { data, games, editing, formatDate, ondone, oncancel }: Props = $props();

	const gameName = (id: number) => games.find((g) => g.id === id)?.name ?? '?';

	// The parent makes a new form for another play
	// svelte-ignore state_referenced_locally
	let date = $state(editing?.date ?? data.today);
	// svelte-ignore state_referenced_locally
	let people = $state<number[]>(editing ? [...editing.people] : []);
	// svelte-ignore state_referenced_locally
	let chosen = $state<{ name: string; times: number }[]>(editing ? [{ name: gameName(editing.gameId), times: editing.times }] : []);
	let busy = $state(false);
	let error = $state('');

	const options = $derived(withCatalogue(games));
	const shortcuts = $derived(games.toSorted((a, b) => b.count - a.count).slice(0, 6));
	const selectable = $derived(data.people.filter((p) => p.active || editing?.people.includes(p.id)));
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
	const names = (ids: number[]) => data.people.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');

	function pick(name: string) {
		if (chosen.some((c) => gameKey(c.name) === gameKey(name))) return;
		chosen = editing ? [{ name, times: chosen[0]?.times ?? 1 }] : [...chosen, { name, times: 1 }];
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
		const status = await send(editing ? { action: 'update', id: editing.id, date, people, game: chosen[0] } : { action: 'add', date, people, games: chosen });
		busy = false;
		if (status !== 200) {
			error = status === 0 ? L('Geen verbinding. Probeer het zo nog eens.', 'No connection. Try again in a moment.') : L('Opslaan is niet gelukt. Controleer de datum en probeer het opnieuw.', 'Saving didn’t work. Check the date and try again.');
			return;
		}
		const what = chosen.map((c) => c.name).join(', ');
		// The date stays: messages are usually worked through day by day
		chosen = [];
		people = [];
		ondone(editing ? L('Gewijzigd.', 'Changed.') : L(`Toegevoegd: ${what}.`, `Added: ${what}.`));
	}

	const ready = $derived(!!date && date <= data.today && people.length > 0 && chosen.length > 0);
	const missing = $derived(
		chosen.length === 0 ? L('Kies eerst een spel', 'Choose a game first') : people.length === 0 ? L('Kies wie er speelden', 'Choose who played') : !ready ? L('Kies een datum tot en met vandaag', 'Choose a date up to today') : ''
	);
</script>

<form onsubmit={save} class="card space-y-5 p-4 sm:p-5">
	<h2 class="text-xl font-extrabold">{editing ? L('Potje wijzigen', 'Change play') : L('Potjes toevoegen', 'Add plays')}</h2>

	<div>
		<GamePicker games={options} label={editing ? L('Ander spel', 'Another game') : L('Welke spellen?', 'Which games?')} allowNew onpick={pick} />
		{#if !editing && shortcuts.length > 0}
			<div class="mt-2 flex flex-wrap gap-2" role="group" aria-label={L('Vaak gespeeld', 'Played often')}>
				{#each shortcuts.filter((g) => !chosen.some((c) => c.name === g.name)) as game (game.id)}
					<button type="button" class="chip max-w-full" onclick={() => pick(game.name)}><span class="truncate">{game.name}</span></button>
				{/each}
			</div>
		{/if}
		{#if chosen.length > 0}
			<ul class="mt-3 space-y-2">
				{#each chosen as game (game.name)}
					<li class="flex items-center gap-1 rounded-lg bg-brand-50 py-1 pl-3 pr-1">
						<span class="min-w-0 flex-1 break-words font-semibold text-brand-800">{game.name}</span>
						<button type="button" class="h-11 w-11 shrink-0 rounded-lg text-xl font-bold text-brand-800 disabled:opacity-40" disabled={game.times <= 1} aria-label={L(`${game.name} een keer minder`, `${game.name} one time less`)} onclick={() => game.times--}>−</button>
						<span class="w-8 shrink-0 text-center font-bold" aria-live="polite">{game.times}×</span>
						<button type="button" class="h-11 w-11 shrink-0 rounded-lg text-xl font-bold text-brand-800 disabled:opacity-40" disabled={game.times >= MAX_TIMES} aria-label={L(`${game.name} een keer vaker`, `${game.name} one time more`)} onclick={() => game.times++}>+</button>
						{#if !editing}
							<button type="button" class="h-11 w-11 shrink-0 rounded-lg text-xl text-brand-800" aria-label={L(`${game.name} weghalen`, `Remove ${game.name}`)} onclick={() => (chosen = chosen.filter((c) => c.name !== game.name))}>×</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<fieldset>
		<legend class="mb-2 font-semibold">{L('Wie speelden er?', 'Who played?')}</legend>
		<div class="flex flex-wrap gap-2">
			{#each selectable as person (person.id)}
				<button type="button" class="chip" aria-pressed={people.includes(person.id)} onclick={() => togglePerson(person.id)}><Avatar name={person.name} emoji={person.emoji} /> {person.name}</button>
			{/each}
			<button type="button" class="chip" aria-pressed={everybody} onclick={() => (people = everybody ? [] : selectable.map((p) => p.id))}>{L('Iedereen', 'Everybody')}</button>
		</div>
	</fieldset>

	<div>
		<label for="played-on" class="font-semibold">{L('Wanneer?', 'When?')}</label>
		<div class="mt-2 flex flex-wrap gap-2">
			<button type="button" class="chip" aria-pressed={date === data.today} onclick={() => (date = data.today)}>{L('Vandaag', 'Today')}</button>
			<button type="button" class="chip" aria-pressed={date === yesterday} onclick={() => (date = yesterday)}>{L('Gisteren', 'Yesterday')}</button>
			<input id="played-on" type="date" bind:value={date} max={data.today} required class="field min-w-36 flex-1" />
		</div>
	</div>

	{#if doubles.length > 0}
		<div role="status" class="rounded-lg bg-gold-50 px-3 py-2.5 text-gold-800">
			<p class="font-bold">{L('Staat dit er al in?', 'Is this already in the list?')}</p>
			{#each doubles as play (play.id)}
				<p>{gameName(play.gameId)}, {formatDate(play.date)}, {L('met', 'with')} {names(play.people)}</p>
			{/each}
		</div>
	{/if}
	{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}

	<div class="flex gap-2">
		<button type="submit" disabled={busy || !ready} class="btn btn-solid h-14 flex-1 text-lg">
			{missing || (doubles.length > 0 ? L('Toch opslaan', 'Save anyway') : editing ? L('Opslaan', 'Save') : L('Toevoegen', 'Add'))}
		</button>
		{#if oncancel}<button type="button" class="btn btn-quiet h-14" onclick={oncancel}>{L('Annuleren', 'Cancel')}</button>{/if}
	</div>
</form>
