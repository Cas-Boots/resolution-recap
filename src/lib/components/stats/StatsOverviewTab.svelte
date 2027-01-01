<script lang="ts">
	import { isSporting } from '#lib/metrics.ts';
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { forecastTotal } from '#lib/forecast.ts';
	import { seasonDayOfYear } from '#lib/seasonRules.ts';
	import { allSports } from '#lib/sports.ts';
	import { getLocale, getT, L } from '#lib/stores/locale.svelte.ts';
	import RankingCard from './RankingCard.svelte';
	import { decimal, formatDate, joinNames, parseDate, rankPeople, times, type Metric, type RankRow, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	const t = $derived(getT());
	const year = $derived(data.season.year);
	const day = $derived(seasonDayOfYear(year, parseDate(data.today)));

	// Period: the whole season unless the URL says otherwise
	const fullYear = $derived(data.startDate === `${year}-01-01` && data.endDate === `${year}-12-31`);
	const period = $derived(`${formatDate(data.startDate, { day: 'numeric', month: 'short' })} ${L('t/m', 'to')} ${formatDate(data.endDate)}`);
	const caption = $derived(
		!fullYear ? period : finished ? L(`Eindstand ${year}`, `Final result ${year}`) : L(`${year}, dag ${day}`, `${year}, day ${day}`)
	);

	function applyPeriod(event: SubmitEvent) {
		event.preventDefault();
		const form = new FormData(event.currentTarget as HTMLFormElement);
		const a = String(form.get('startDate'));
		const b = String(form.get('endDate'));
		// Picked the wrong way round: swap them
		const [startDate, endDate] = a <= b ? [a, b] : [b, a];
		goto(resolve(`stats?${new URLSearchParams({ startDate, endDate, tab: 'overview' })}`), { reset: false });
	}

	const daysCounted = $derived.by(() => {
		const end = finished || data.endDate < data.today ? data.endDate : data.today;
		return Math.max(1, Math.round((Date.parse(end) - Date.parse(data.startDate)) / 86400000) + 1);
	});

	/** Expected total on 31 December. New people have no baseline: then the group's average counts. */
	function projected(row: RankRow, baseline: number | undefined): number {
		const known = Object.values(data.baselines);
		const usual = (baseline ?? known.reduce((sum, n) => sum + n, 0) / Math.max(1, known.length)) / 365;
		return forecastTotal({ count: row.count, dayOfYear: day, year, usual }).expected;
	}

	function detailFor(metric: Metric) {
		// Last season only counted sport, so only sport can be compared with it
		const baselines = isSporting(metric.name) ? data.baselines : {};
		return (row: RankRow): string => {
			const perWeek = L(
				`${decimal((row.count / daysCounted) * 7)} per week`,
				`${decimal((row.count / daysCounted) * 7)} a week`
			);
			if (!isSporting(metric.name) || daysCounted < 14) return '';
			if (!fullYear) return perWeek;
			const baseline = baselines[row.id];
			if (!finished) {
				const end = projected(row, baseline);
				return `${perWeek}, ${L(`op weg naar ${end}`, `heading for ${end}`)}${baseline ? ` (${baseline} ${L('in', 'in')} ${data.baselineYear})` : ''}`;
			}
			if (baseline === undefined) return perWeek;
			const diff = row.count - baseline;
			const compared =
				diff === 0
					? L(`evenveel als in ${data.baselineYear}`, `same as in ${data.baselineYear}`)
					: diff > 0
						? L(`${diff} meer dan in ${data.baselineYear}`, `${diff} more than in ${data.baselineYear}`)
						: L(`${-diff} minder dan in ${data.baselineYear}`, `${-diff} fewer than in ${data.baselineYear}`);
			return `${perWeek}, ${compared}`;
		};
	}

	const sportRankings = $derived(data.metrics.filter((m) => isSporting(m.name)));
	const otherRankings = $derived(data.metrics.filter((m) => !isSporting(m.name)));
	const hasEntries = $derived(data.stats.some((s) => s.count > 0));

	// Sport mix. The server sends English names; look up the translated ones
	const SHORT_LIST = 5;
	let showAllSports = $state(false);
	const sports = $derived(showAllSports ? data.sportTotals : data.sportTotals.slice(0, SHORT_LIST));
	const sportMax = $derived(data.sportTotals[0]?.total ?? 1);

	function sportLabel(name: string): string {
		const sport = allSports().find((s) => s.englishLabel === name);
		if (sport) return t.sports[sport.translationKey] ?? sport.englishLabel;
		if (getLocale() === 'nl' && name === 'Walking') return 'Wandelen';
		return name;
	}

	const startList = $derived([...data.people].sort((a, b) => (data.baselines[b.id] ?? 0) - (data.baselines[a.id] ?? 0)));

	const winners = $derived(
		data.pastSeasons
			.filter((s) => s.year < year)
			.slice(0, 3)
			.map((s) => {
				const first = s.results.filter((r) => r.rank === 1);
				return { year: s.year, emoji: s.metric_emoji, names: joinNames(first.map((r) => `${r.person_emoji} ${r.person_name}`)), score: first[0]?.score ?? null };
			})
	);
</script>

{#if hasEntries || !fullYear}
	<details class="group print:hidden" open={!fullYear}>
		<summary class="flex min-h-11 list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
			<span class="text-gray-600">{L('Periode', 'Period')}</span>
			<span class="font-semibold">{fullYear ? L(`heel ${year}`, `all of ${year}`) : period}</span>
			<ChevronDown size={18} aria-hidden="true" class="group-open:rotate-180" />
		</summary>
		<form onsubmit={applyPeriod} class="card mt-1 grid grid-cols-2 gap-3 p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
			<label class="min-w-0 text-sm font-medium">
				{L('Van', 'From')}
				<input type="date" name="startDate" required min="{year}-01-01" max="{year}-12-31" value={data.startDate} class="field mt-1 min-w-0" />
			</label>
			<label class="min-w-0 text-sm font-medium">
				{L('Tot en met', 'Up to and including')}
				<input type="date" name="endDate" required min="{year}-01-01" max="{year}-12-31" value={data.endDate} class="field mt-1 min-w-0" />
			</label>
			<button class="btn btn-solid">{L('Toon stand', 'Show ranking')}</button>
			{#if !fullYear}
				<a href={resolve('stats?tab=overview')} data-sveltekit-reset="false" class="btn btn-quiet">{L('Heel het jaar', 'Whole year')}</a>
			{/if}
		</form>
	</details>
{/if}

{#if !hasEntries && !fullYear}
	<div class="card p-6">
		<h2 class="text-lg font-bold">{L('Niets gelogd in deze periode', 'Nothing logged in this period')}</h2>
		<p class="mt-1 text-gray-600">{L('Kies hierboven andere datums.', 'Pick other dates above.')}</p>
	</div>
{:else if !hasEntries}
	<section class="card p-4 sm:p-6">
		<h2 class="text-2xl font-extrabold">{L('Iedereen staat nog gelijk', 'Everyone is still level')}</h2>
		<p class="mt-1 text-gray-600">{L('De eerste streep van', 'The first mark of')} {year} {L('moet nog gezet worden.', 'is still up for grabs.')}</p>
		{#if Object.keys(data.baselines).length > 0}
			<p class="mt-5 mb-2 font-semibold">{L(`Zo vaak sportte iedereen in ${data.baselineYear}`, `Workouts per person in ${data.baselineYear}`)}</p>
		{/if}
		<ul class="grid grid-cols-2 gap-x-6 {Object.keys(data.baselines).length > 0 ? '' : 'mt-5'} sm:grid-cols-3">
			{#each startList as person (person.id)}
				<li class="border-t">
					<a href={resolve(`person/${person.id}`)} class="flex min-h-12 items-center gap-2">
						<span class="min-w-0 flex-1 truncate font-semibold"><Avatar name={person.name} emoji={person.emoji} /> {person.name}</span>
						{#if data.baselines[person.id] !== undefined}
							<b>{data.baselines[person.id]}</b>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
		<a href={resolve('add')} class="btn btn-solid mt-5">{L('Zet de eerste streep', 'Log the first one')}</a>
	</section>
	{@render previousWinners()}
{:else}
	<div class="grid items-start gap-5 md:grid-cols-5">
		<div class="space-y-5 md:col-span-3">
			{#each sportRankings as metric (metric.id)}
				<RankingCard {metric} {caption} rows={rankPeople(data.stats, metric.id)} detail={detailFor(metric)} />
			{/each}

			{#if fullYear && data.sportTotals.length > 0}
				<section class="card p-4">
					<h2 class="text-lg font-bold">{L('Welke sporten', 'Which sports')}</h2>
					<ul class="mt-3 space-y-3">
						{#each sports as sport (sport.tag)}
							<li>
								<span class="flex items-center justify-between gap-3">
									<span class="flex min-w-0 items-center gap-2 font-medium"><ActivityIcon sport={sport.value} size="2rem" /> {sportLabel(sport.tag)}</span>
									<span class="text-sm text-gray-600"><b class="text-base text-gray-900">{sport.total}</b> ({sport.percentage}%)</span>
								</span>
								<span class="mt-1 block h-2 rounded-r bg-solid" style:width="{Math.max(1, (sport.total / sportMax) * 100)}%"></span>
							</li>
						{/each}
					</ul>
					{#if data.sportTotals.length > SHORT_LIST}
						<button type="button" class="btn btn-quiet mt-4 w-full print:hidden" aria-expanded={showAllSports} onclick={() => (showAllSports = !showAllSports)}>
							{showAllSports ? L('Toon minder', 'Show fewer') : L(`Toon alle ${data.sportTotals.length} sporten`, `Show all ${data.sportTotals.length} sports`)}
						</button>
					{/if}
				</section>
			{/if}
		</div>
		<div class="space-y-5 md:col-span-2">
			{#each otherRankings as metric (metric.id)}
				<RankingCard {metric} {caption} rows={rankPeople(data.stats, metric.id)} detail={detailFor(metric)} />
			{/each}
			{@render previousWinners()}
		</div>
	</div>
{/if}

{#snippet previousWinners()}
	{#if winners.length > 0}
		<section class="card p-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-lg font-bold">{L('Eerdere winnaars', 'Previous winners')}</h2>
				<a href={resolve('history')} class="btn btn-quiet print:hidden">{L('Alle jaren', 'All years')}</a>
			</div>
			<ul class="mt-2 divide-y">
				{#each winners as winner (winner.year)}
					<li class="flex items-center gap-3 py-2.5">
						<span class="w-12 text-gray-600">{winner.year}</span>
						<span class="flex-1 font-semibold">{winner.names}</span>
						{#if winner.score !== null}<span class="text-sm text-gray-600">{winner.emoji} {times(winner.score)}</span>{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}
