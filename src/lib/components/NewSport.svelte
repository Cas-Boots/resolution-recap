<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { allSports, findSport, parseSportName, type SportEntry } from '#lib/sports.ts';
	import { getT, L } from '#lib/stores/locale.svelte.ts';

	/** Gets the value of an existing sport, or the name of a new one */
	let { onchoose }: { onchoose: (sport: string) => void } = $props();

	const t = $derived(getT());
	let dialog: HTMLDialogElement;
	let text = $state('');

	export function open() {
		text = '';
		dialog.showModal();
	}

	const label = (s: SportEntry) => t.sports[s.translationKey] ?? s.englishLabel;
	const typed = $derived(text.trim().toLowerCase());
	const name = $derived(parseSportName(text));
	// Prevents the same sport under two names
	const matches = $derived(
		typed.length < 2
			? []
			: allSports()
					.filter((s) => s.value !== 'other' && [label(s), s.englishLabel].some((l) => l.toLowerCase().includes(typed) || (l.length > 3 && typed.includes(l.toLowerCase()))))
					.slice(0, 4)
	);
	const exact = $derived(matches.find((s) => label(s).toLowerCase() === typed) ?? findSport(typed));

	function choose(sport: string) {
		dialog.close();
		onchoose(sport);
	}
	function use() {
		if (exact) choose(exact.value);
		else if (name) choose(name);
	}
</script>

<dialog bind:this={dialog} onclick={(e) => e.target === dialog && dialog.close()} aria-labelledby="new-sport-title" class="m-auto w-[min(28rem,calc(100%-2rem))] rounded-xl bg-surface p-5 text-left text-gray-800 backdrop:bg-black/60">
	<!-- No <form>: this can sit inside one, and forms cannot be nested -->
		<h2 id="new-sport-title" class="text-xl font-extrabold">{L('Nieuwe sport', 'New sport')}</h2>
		<label class="mt-3 block font-semibold">
			{L('Hoe heet de sport?', 'What is the sport called?')}
			<input type="text" bind:value={text} maxlength="40" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); use(); } }} class="field mt-2 h-14 text-lg" />
		</label>
		{#if matches.length > 0}
			<p class="mt-4 font-semibold">{L('Bedoel je een van deze?', 'Do you mean one of these?')}</p>
			<div class="mt-2 flex flex-wrap gap-2">
				{#each matches as s (s.value)}
					<button type="button" class="chip" onclick={() => choose(s.value)}><ActivityIcon sport={s.value} size="2.4rem" /> {label(s)}</button>
				{/each}
			</div>
		{/if}
		{#if typed.length > 1 && !name}
			<p role="alert" class="mt-3 text-danger-700">{L('Gebruik alleen letters en cijfers, en geen komma’s.', 'Use only letters and digits, no commas.')}</p>
		{:else}
			<p class="mt-3 text-gray-600">{L('Je kunt er meteen mee loggen. De beheerder zet de sport later in de lijst.', 'You can log with it right away. A manager adds the sport to the list later.')}</p>
		{/if}
		<div class="mt-4 flex gap-2">
			<button type="button" onclick={use} disabled={!name && !exact} class="btn btn-solid h-14 min-w-0 flex-1"><span class="truncate">{exact ? L(`${label(exact)} kiezen`, `Choose ${label(exact)}`) : L('Gebruiken', 'Use')}</span></button>
			<button type="button" onclick={() => dialog.close()} class="btn btn-quiet h-14">{L('Annuleren', 'Cancel')}</button>
		</div>
</dialog>
