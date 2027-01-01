<script lang="ts">
	import type { Metric, Person } from '#lib/server/db/index.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import DuelBars from './DuelBars.svelte';
	import { num } from './text';

	interface Props {
		comparisons: { personId: number; personName: string; personEmoji: string; metrics: Record<string, number> }[];
		metrics: Metric[];
		person: Person;
		metricTotals: Record<string, number>;
		sportName: string;
		finished: boolean;
	}

	let { comparisons, metrics, person, metricTotals, sportName, finished }: Props = $props();

	const gap = (other: Props['comparisons'][number]) => (metricTotals[sportName] ?? 0) - (other.metrics[sportName] ?? 0);

	let picked = $state<number | null>(null);
	// Start with whoever is closest in sport: that is the race that matters
	const closest = $derived([...comparisons].sort((a, b) => Math.abs(gap(a)) - Math.abs(gap(b)))[0]);
	const other = $derived(comparisons.find((c) => c.personId === picked) ?? closest);

	const verdict = $derived.by(() => {
		if (!other) return '';
		const difference = gap(other);
		if (difference === 0) return L(`${person.name} en ${other.personName} sportten even vaak.`, `${person.name} and ${other.personName} did the same number of workouts.`);
		const [ahead, behind] = difference > 0 ? [person.name, other.personName] : [other.personName, person.name];
		const n = num(Math.abs(difference));
		return finished
			? L(`${ahead} sportte ${n} keer vaker dan ${behind}.`, `${ahead} did ${n} more ${n === '1' ? 'workout' : 'workouts'} than ${behind}.`)
			: L(`${ahead} ligt ${n} keer sporten voor op ${behind}.`, `${ahead} is ${n} ${n === '1' ? 'workout' : 'workouts'} ahead of ${behind}.`);
	});
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold text-gray-900">{person.name} {L('naast', 'next to')}</h2>
	{#if other}
		<div class="mt-3 flex flex-wrap gap-2">
			{#each comparisons as c (c.personId)}
				<button type="button" class="chip" aria-pressed={c.personId === other.personId} onclick={() => (picked = c.personId)}>
					{c.personEmoji} {c.personName}
				</button>
			{/each}
		</div>
		<p class="mt-5 text-lg text-gray-900" aria-live="polite">{verdict}</p>
		<div class="mt-4 space-y-5">
			{#each metrics as metric (metric.id)}
				<DuelBars
					title={translateMetric(metric.name, getLocale(), metric.name_nl)}
					a={{ name: person.name, emoji: person.emoji, score: metricTotals[metric.name] ?? 0 }}
					b={{ name: other.personName, emoji: other.personEmoji, score: other.metrics[metric.name] ?? 0 }}
				/>
			{/each}
		</div>
	{:else}
		<p class="mt-2 text-gray-700">{L('Er is nog niemand anders om mee te vergelijken.', 'There is nobody else to compare with yet.')}</p>
	{/if}
</section>
