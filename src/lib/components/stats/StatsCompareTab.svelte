<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { isCake } from '#lib/metrics.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import MetricChips from './MetricChips.svelte';
	import { metricLabel, monthName, rankPeople, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	// Start with the two at the top of the ranking
	const ranking = rankPeople(data.stats, data.metrics[0].id);
	let ids = $state([ranking[0]?.id, ranking[1]?.id]);

	const pair = $derived(ids.map((id) => data.people.find((p) => p.id === id)));
	const duel = $derived(pair[0] && pair[1] ? [pair[0], pair[1]] : null);

	const scores = $derived(
		data.metrics.map((metric) => {
			const [a, b] = ids.map((id) => data.stats.find((s) => s.person_id === id && s.metric_id === metric.id)?.count ?? 0);
			return { metric, a, b };
		})
	);

	let metricId = $state(data.metrics[0].id);
	const metric = $derived(data.metrics.find((m) => m.id === metricId) ?? data.metrics[0]);
	const months = $derived(
		Array.from({ length: finished ? 12 : Number(data.today.slice(5, 7)) }, (_, month) => {
			const key = `${data.season.year}-${String(month + 1).padStart(2, '0')}`;
			const [a, b] = ids.map(
				(id) => data.monthlyStats.find((s) => s.month === key && s.person_id === id && s.metric_id === metric.id)?.count ?? 0
			);
			return { month, a, b };
		})
	);
	const maxMonth = $derived(Math.max(1, ...months.flatMap((m) => [m.a, m.b])));
	const wins = $derived([months.filter((m) => m.a > m.b).length, months.filter((m) => m.b > m.a).length]);

	function verdict(a: number, b: number): string {
		if (!duel) return '';
		if (a === b) return L('Gelijk', 'Level');
		const leader = duel[a > b ? 0 : 1].name;
		const gap = Math.abs(a - b);
		return finished ? L(`${leader} wint met ${gap} verschil`, `${leader} wins by ${gap}`) : L(`${leader} staat ${gap} voor`, `${leader} leads by ${gap}`);
	}

	const strong = $derived(isCake(metric.name) ? 'bg-cake' : 'bg-solid');
	const weak = $derived(isCake(metric.name) ? 'bg-berry-300' : 'bg-brand-300');
</script>

{#if data.people.length < 2}
	<section class="card p-6">
		<h2 class="text-lg font-bold">{L('Je hebt twee mensen nodig', 'You need two people')}</h2>
		<p class="mt-1 text-gray-600">{L('Voeg bij Instellingen nog iemand toe.', 'Add someone else in Settings.')}</p>
	</section>
{:else}
	<section class="card p-4 sm:p-6">
		<div class="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
			{#each [0, 1] as side}
				{#if side === 1}<span class="flex min-h-11 items-center text-gray-600">{L('tegen', 'vs')}</span>{/if}
				<select
					class="field min-w-0 font-semibold"
					value={ids[side]}
					aria-label={side === 0 ? L('Eerste persoon', 'First person') : L('Tweede persoon', 'Second person')}
					onchange={(e) => (ids[side] = Number(e.currentTarget.value))}
				>
					{#each data.people as person (person.id)}
						<option value={person.id} disabled={person.id === ids[1 - side]}>{person.emoji} {person.name}</option>
					{/each}
				</select>
			{/each}
		</div>

		{#each scores as { metric: m, a, b } (m.id)}
			<div class="mt-4 border-t pt-4 text-center">
				<h2 class="font-semibold"><ActivityIcon metric={m} /> {metricLabel(m)}</h2>
				<div class="mt-1 grid grid-cols-[1fr_6rem_1fr] items-center gap-3">
					<span class="score text-5xl {a >= b ? (isCake(m.name) ? 'text-berry-600' : 'text-brand-600') : 'text-gray-500'}">{a}</span>
					<span class="text-sm text-balance text-gray-600">{verdict(a, b)}</span>
					<span class="score text-5xl {b >= a ? (isCake(m.name) ? 'text-berry-600' : 'text-brand-600') : 'text-gray-500'}">{b}</span>
				</div>
			</div>
		{/each}
	</section>

	{#if duel}
		<section class="card p-4 sm:p-6">
			<h2 class="text-lg font-bold">{L('Maand voor maand', 'Month by month')}</h2>
			<p class="text-gray-600">
				{L(
					`${duel[0].name} deed meer in ${wins[0]} ${wins[0] === 1 ? 'maand' : 'maanden'}, ${duel[1].name} in ${wins[1]}.`,
					`${duel[0].name} did more in ${wins[0]} ${wins[0] === 1 ? 'month' : 'months'}, ${duel[1].name} in ${wins[1]}.`
				)}
			</p>
			<div class="mt-3"><MetricChips metrics={data.metrics} bind:selected={metricId} /></div>
			<table class="mt-4 w-full table-fixed">
				<thead>
					<tr>
						<th scope="col" class="pb-2 text-right"><Avatar name={duel[0].name} emoji={duel[0].emoji} /> {duel[0].name}</th>
						<th class="w-12"><span class="sr-only">{L('Maand', 'Month')}</span></th>
						<th scope="col" class="pb-2 text-left"><Avatar name={duel[1].name} emoji={duel[1].emoji} /> {duel[1].name}</th>
					</tr>
				</thead>
				<tbody>
					{#each months as { month, a, b } (month)}
						<tr>
							<td class="h-8">
								<span class="flex items-center justify-end gap-2">
									<span class={a > b ? 'font-bold' : 'text-gray-600'}>{a}</span>
									<span class="h-5 rounded-l {a > b ? strong : weak}" style:width="{(a / maxMonth) * 75}%"></span>
								</span>
							</td>
							<th scope="row" class="text-center text-sm font-medium text-gray-600">{monthName(month, 'short')}</th>
							<td>
								<span class="flex items-center gap-2">
									<span class="h-5 rounded-r {b > a ? strong : weak}" style:width="{(b / maxMonth) * 75}%"></span>
									<span class={b > a ? 'font-bold' : 'text-gray-600'}>{b}</span>
								</span>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
	{/if}
{/if}
