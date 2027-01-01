<script lang="ts">
	import { MAX_GAME_NAME, parseGameName, type GameOption } from '#lib/boardGames.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import GamePicker from './GamePicker.svelte';
	import { send } from './send';

	type Game = GameOption & { id: number };
	interface Props {
		game: Game;
		games: Game[];
		/** Who played it how often, and when */
		facts: { players: { id: number; name: string; emoji: string; count: number }[]; when: string };
		ondone: (message: string) => void;
	}
	let { game, games, facts, ondone }: Props = $props();

	// svelte-ignore state_referenced_locally
	let name = $state(game.name);
	let busy = $state(false);
	let error = $state('');

	async function submit(body: object, message: string) {
		busy = true;
		error = '';
		const { status } = await send({ id: game.id, ...body });
		busy = false;
		if (status === 200) ondone(message);
		else if (status === 409) error = L('Die naam hoort al bij een ander spel. Voeg ze hieronder samen.', 'That name belongs to another game. Merge them below.');
		else error = L('Dat is niet gelukt. Probeer het opnieuw.', 'That didn’t work. Try again.');
	}

	function rename(event: SubmitEvent) {
		event.preventDefault();
		const neat = parseGameName(name);
		if (neat) void submit({ action: 'rename', name: neat }, L(`Het spel heet nu ${neat}.`, `The game is now called ${neat}.`));
	}

	function merge(into: string) {
		const target = games.find((g) => g.name === into);
		if (!target || busy) return;
		if (!confirm(L(`Alle rondes van ${game.name} omzetten naar ${target.name}? Dit kun je niet terugdraaien.`, `Change all rounds of ${game.name} to ${target.name}? You can’t undo this.`))) return;
		void submit({ action: 'merge', into: target.id }, L(`${game.name} telt nu als ${target.name}.`, `${game.name} now counts as ${target.name}.`));
	}
</script>

<div class="space-y-5 border-t bg-gray-50 p-4">
	<div>
		<ul class="flex flex-wrap gap-x-4 gap-y-2">
			{#each facts.players as player (player.id)}<li class="flex items-center gap-2"><Avatar name={player.name} emoji={player.emoji} size="2rem" /> {player.name} <strong>{player.count}×</strong></li>{/each}
		</ul>
		<p class="mt-2 text-gray-600">{facts.when}</p>
	</div>
	<form onsubmit={rename}>
		<label class="block font-semibold">
			{L('Naam', 'Name')}
			<input type="text" bind:value={name} maxlength={MAX_GAME_NAME} required class="field mt-2 font-normal" />
		</label>
		<button type="submit" disabled={busy || !parseGameName(name) || name === game.name} class="btn btn-solid mt-2">{L('Naam opslaan', 'Save name')}</button>
	</form>
	{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}
	{#if games.length > 1}
		<div>
			<GamePicker games={games.filter((g) => g.id !== game.id)} label={L('Dubbel? Voeg samen met', 'Double? Merge with')} onpick={merge} />
		</div>
	{/if}
</div>
