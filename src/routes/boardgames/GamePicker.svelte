<script lang="ts">
	import { MAX_GAME_NAME, parseGameName, searchGames, type GameOption } from '#lib/boardGames.ts';
	import type { Snippet } from 'svelte';
	import { L } from '#lib/stores/locale.svelte.ts';

	interface Props {
		games: GameOption[];
		label: string;
		onpick: (name: string) => void;
		/** Offer to add a game that is not in the list */
		allowNew?: boolean;
		/** Shown until something is typed */
		children?: Snippet;
	}
	let { games, label, onpick, allowNew = false, children }: Props = $props();

	const id = $props.id();
	let text = $state('');
	let active = $state(0);
	let closed = $state(false);
	let input: HTMLInputElement;
	let list: HTMLElement | undefined = $state();

	const matches = $derived(searchGames(text, games));
	const newName = $derived(allowNew && !matches.some((m) => m.exact) ? parseGameName(text) : null);
	// A new game always comes last, after the ones it could be
	const options = $derived([
		...matches.map(({ game, via }) => ({ name: game.name, via, count: game.count, isNew: false })),
		...(newName ? [{ name: newName, via: null, count: 0, isNew: true }] : [])
	]);
	const open = $derived(options.length > 0 && !closed);

	function pick(name: string) {
		text = '';
		active = 0;
		onpick(name);
		// On a phone the keyboard would cover what comes next
		if (matchMedia('(pointer: coarse)').matches) input?.blur();
		else input?.focus();
	}

	// The combobox pattern of the W3C: focus stays in the field, the arrows move through the list
	function onkeydown(event: KeyboardEvent) {
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
		if (step && options.length > 0) {
			event.preventDefault();
			if (closed) closed = false;
			else active = (active + step + options.length) % options.length;
			list?.children[active]?.scrollIntoView({ block: 'nearest' });
		} else if (event.key === 'Enter') {
			event.preventDefault(); // never sends the form by accident
			if (open) pick(options[active].name);
		} else if (event.key === 'Escape' && text) {
			event.preventDefault();
			if (open) closed = true;
			else text = '';
		}
	}
</script>

<label for="{id}-input" class={children ? 'block text-xl font-extrabold' : 'block font-semibold'}>{label}</label>
<input
	id="{id}-input"
	bind:this={input}
	bind:value={text}
	oninput={() => { active = 0; closed = false; }}
	{onkeydown}
	type="text"
	role="combobox"
	aria-autocomplete="list"
	aria-expanded={open}
	aria-controls="{id}-list"
	aria-activedescendant={open ? `${id}-${active}` : undefined}
	maxlength={MAX_GAME_NAME}
	autocomplete="off"
	autocorrect="off"
	spellcheck="false"
	enterkeyhint="done"
	placeholder={L('Typ een paar letters', 'Type a few letters')}
	class="field mt-2 h-14 text-lg"
/>

<ul bind:this={list} id="{id}-list" role="listbox" aria-label={label} hidden={!open} class="mt-2 divide-y overflow-hidden rounded-lg border">
	{#each options as option, i (`${option.isNew}${option.name}`)}
		<!-- The keyboard works through the field above -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<li
			id="{id}-{i}"
			role="option"
			aria-selected={i === active}
			onclick={() => pick(option.name)}
			onmousedown={(e) => e.preventDefault()}
			class="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50 aria-selected:bg-brand-50"
		>
			<span class="min-w-0 flex-1 break-words">
				{#if option.isNew}
					<span class="font-semibold text-brand-700">{L(`+ “${option.name}” is een nieuw spel`, `+ “${option.name}” is a new game`)}</span>
					{#if matches.length > 0}<span class="block text-sm text-gray-600">{L('Alleen als het hierboven niet staat', 'Only if it is not listed above')}</span>{/if}
				{:else}
					<span class="font-semibold">{option.name}</span>
					{#if option.via}<span class="block text-sm text-gray-600">{L('ook bekend als', 'also known as')} {option.via}</span>{/if}
				{/if}
			</span>
			{#if option.count > 0}<span class="shrink-0 text-sm text-gray-600">{option.count}×</span>{/if}
		</li>
	{/each}
</ul>
<p role="status" class={text.trim() && options.length === 0 ? 'mt-2 text-gray-600' : 'sr-only'}>
	{#if text.trim()}{options.length === 0 ? L('Geen spel gevonden.', 'No game found.') : L(`${matches.length} gevonden`, `${matches.length} found`)}{/if}
</p>
{#if !text.trim()}{@render children?.()}{/if}
