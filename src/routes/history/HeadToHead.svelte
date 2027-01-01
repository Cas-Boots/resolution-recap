<script lang="ts">
	import type { HistoricalSeason } from '#lib/server/db/index.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import DuelBars from '#lib/components/person/DuelBars.svelte';

	let { seasons }: { seasons: HistoricalSeason[] } = $props();

	// The 2025 results say Bas, the other seasons Bastiaan
	const shortName = (name: string) => (name === 'Bastiaan' ? 'Bas' : name);

	const people = $derived.by(() => {
		const found = new Map<string, string>();
		for (const season of seasons) for (const r of season.results) if (!found.has(shortName(r.person_name))) found.set(shortName(r.person_name), r.person_emoji);
		return [...found].map(([name, emoji]) => ({ name, emoji })).sort((a, b) => a.name.localeCompare(b.name));
	});

	// Start with last season's numbers one and two
	const initial = seasons[0]?.results.slice(0, 2).map((r) => shortName(r.person_name)) ?? [];
	let first = $state(initial[0] ?? '');
	let second = $state(initial[1] ?? '');

	const emojiOf = (name: string) => people.find((p) => p.name === name)?.emoji ?? '';

	const duels = $derived(
		seasons.flatMap((season) => {
			const a = season.results.find((r) => shortName(r.person_name) === first);
			const b = season.results.find((r) => shortName(r.person_name) === second);
			return a && b ? [{ season, a: a.score, b: b.score }] : [];
		})
	);
	// Without a score for both there is no winner
	const counted = $derived(duels.filter((d) => d.a !== null && d.b !== null));
	const winsFirst = $derived(counted.filter((d) => d.a! > d.b!).length);
	const winsSecond = $derived(counted.filter((d) => d.b! > d.a!).length);

	const verdict = $derived.by(() => {
		if (winsFirst === winsSecond) return L('Ze staan gelijk in gewonnen seizoenen.', 'They are level on seasons won.');
		const [leader, wins] = winsFirst > winsSecond ? [first, winsFirst] : [second, winsSecond];
		if (counted.length === 1) return L(`${leader} won het enige seizoen dat ze samen deden.`, `${leader} won the only season they shared.`);
		return L(`${leader} won ${wins} van de ${counted.length} seizoenen.`, `${leader} won ${wins} of ${counted.length} seasons.`);
	});
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold text-gray-900">{L('Twee mensen naast elkaar', 'Two people side by side')}</h2>

	<div class="mt-3 grid grid-cols-2 gap-3">
		<div>
			<label for="duel-first" class="mb-1 block text-sm font-medium text-gray-700">{L('Eerste persoon', 'First person')}</label>
			<select id="duel-first" bind:value={first} class="field">
				{#each people as p}<option value={p.name} disabled={p.name === second}>{p.emoji} {p.name}</option>{/each}
			</select>
		</div>
		<div>
			<label for="duel-second" class="mb-1 block text-sm font-medium text-gray-700">{L('Tweede persoon', 'Second person')}</label>
			<select id="duel-second" bind:value={second} class="field">
				{#each people as p}<option value={p.name} disabled={p.name === first}>{p.emoji} {p.name}</option>{/each}
			</select>
		</div>
	</div>

	{#if duels.length === 0}
		<p class="mt-6 text-gray-700">{L('Deze twee deden nog nooit in hetzelfde seizoen mee. Kies iemand anders.', 'These two never played in the same season. Pick someone else.')}</p>
	{:else}
		<div class="my-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
			<p class="text-right">
				<span class="block truncate font-bold text-gray-900">{emojiOf(first)} {first}</span>
				<span class="score text-5xl text-gray-900">{winsFirst}</span>
			</p>
			<span class="h-16 w-0.5 bg-gray-300" aria-hidden="true"></span>
			<p class="text-left">
				<span class="block truncate font-bold text-gray-900">{emojiOf(second)} {second}</span>
				<span class="score text-5xl text-gray-900">{winsSecond}</span>
			</p>
			<p class="col-span-3 text-gray-700">{verdict}</p>
		</div>

		<div class="space-y-5 border-t border-gray-200 pt-5">
			{#each duels as duel (duel.season.year)}
				<DuelBars
					title={String(duel.season.year)}
					subtitle={translateMetric(duel.season.metric, getLocale())}
					a={{ name: first, emoji: emojiOf(first), score: duel.a }}
					b={{ name: second, emoji: emojiOf(second), score: duel.b }}
				/>
			{/each}
		</div>
	{/if}
</section>
