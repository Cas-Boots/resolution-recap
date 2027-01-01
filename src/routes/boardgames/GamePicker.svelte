<script lang="ts">
	import { MAX_GAME_NAME, parseGameName, searchGames, type GameOption } from '$lib/boardGames';
	import { L } from '$lib/stores/locale.svelte';

	interface Props {
		games: GameOption[];
		label: string;
		onpick: (name: string) => void;
		/** Offer to add a game that is not in the list */
		allowNew?: boolean;
	}
	let { games, label, onpick, allowNew = false }: Props = $props();

	let text = $state('');
	let input: HTMLInputElement;

	const matches = $derived(searchGames(text, games));
	const newName = $derived(allowNew && !matches.some((m) => m.exact) ? parseGameName(text) : null);

	function pick(name: string) {
		text = '';
		onpick(name);
		input.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		const first = matches[0]?.game.name ?? newName;
		if (first) pick(first);
	}
</script>

<label class="block font-semibold">
	{label}
	<input
		bind:this={input}
		bind:value={text}
		{onkeydown}
		type="text"
		maxlength={MAX_GAME_NAME}
		autocomplete="off"
		autocorrect="off"
		spellcheck="false"
		enterkeyhint="done"
		placeholder={L('Typ een paar letters', 'Type a few letters')}
		class="field mt-2 h-14 text-lg font-normal"
	/>
</label>

{#if matches.length > 0 || newName}
	<ul class="mt-2 divide-y rounded-lg border">
		{#each matches as { game, via } (game.name)}
			<li>
				<button type="button" onclick={() => pick(game.name)} class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-gray-50">
					<span class="min-w-0 flex-1 break-words">
						<span class="font-semibold">{game.name}</span>
						{#if via}<span class="block text-sm text-gray-600">{L('ook bekend als', 'also known as')} {via}</span>{/if}
					</span>
					{#if game.count > 0}<span class="shrink-0 text-sm text-gray-600">{game.count}×</span>{/if}
				</button>
			</li>
		{/each}
		{#if newName}
			<li>
				<button type="button" onclick={() => pick(newName)} class="min-h-12 w-full px-3 py-2 text-left hover:bg-gray-50">
					<span class="break-words font-semibold text-brand-700">{L(`+ “${newName}” is een nieuw spel`, `+ “${newName}” is a new game`)}</span>
					{#if matches.length > 0}<span class="block text-sm text-gray-600">{L('Alleen als het hierboven niet staat', 'Only if it is not listed above')}</span>{/if}
				</button>
			</li>
		{/if}
	</ul>
{:else if text.trim()}
	<p class="mt-2 text-gray-600">{L('Geen spel gevonden.', 'No game found.')}</p>
{/if}
