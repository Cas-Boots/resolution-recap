<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import type { PlayerStats } from '#lib/leveling.ts';
	import type { GoalWithNames, Metric, Prediction, StreakData, YearOverYearComparison } from '#lib/server/db/index.ts';
	import { PACE_FROM } from '#lib/forecast.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { isCake } from '#lib/metrics.ts';
	import PersonSportMix from './PersonSportMix.svelte';
	import { days, num, weeks } from './text';

	interface Props {
		name: string;
		finished: boolean;
		dayOfYear: number;
		playerStats: PlayerStats;
		metrics: Metric[];
		sportId: number | null;
		goals: GoalWithNames[];
		streaks: Record<number, StreakData | undefined>;
		consistency: { active: number; total: number } | null;
		prediction: Prediction | null;
		yearOverYear: YearOverYearComparison | null;
		streakWarnings: { metric_name: string; current_streak: number }[];
		sportCounts: { tag: string; count: number }[];
		metricTotals: Record<string, number>;
		onShowInsights: () => void;
	}

	let {
		name,
		finished,
		dayOfYear,
		playerStats,
		metrics,
		sportId,
		goals,
		streaks,
		consistency,
		prediction,
		yearOverYear,
		streakWarnings,
		sportCounts,
		metricTotals,
		onShowInsights
	}: Props = $props();

	const metricName = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.name_nl);
	const level = $derived(playerStats.level);

	// In the first two weeks the pace says nothing yet
	const early = $derived(!finished && dayOfYear < PACE_FROM);
	const versus = $derived.by(() => {
		if (!yearOverYear || yearOverYear.difference === null || early) return null;
		const { difference, previous_year: year, previous_score: score } = yearOverYear;
		const n = num(Math.abs(difference));
		const note = L(`toen ${num(score ?? 0)} keer`, `${num(score ?? 0)} back then`);
		if (difference === 0) return { label: L(`Vergeleken met ${year}`, `Compared with ${year}`), value: L('gelijk', 'level'), note };
		return {
			label: finished ? L(`Vergeleken met ${year}`, `Compared with ${year}`) : L(`Tempo tegenover ${year}`, `Pace against ${year}`),
			value: finished
				? `${n} ${difference > 0 ? L('meer', 'more') : L('minder', 'fewer')}`
				: `${n} ${difference > 0 ? L('voor', 'ahead') : L('achter', 'behind')}`,
			note: finished ? note : L(`toen ${num(score ?? 0)} in het hele jaar`, `${num(score ?? 0)} that whole year`)
		};
	});

	// Sport and its goal are already in the header
	const otherMetrics = $derived(
		metrics
			.filter((m) => m.id !== sportId)
			.map((metric) => ({ metric, count: metricTotals[metric.name] ?? 0, goal: goals.find((g) => g.metric_id === metric.id)?.target ?? null }))
	);

	const streakRows = $derived(metrics.flatMap((metric) => (streaks[metric.id]?.total_entries ? [{ metric, streak: streaks[metric.id]! }] : [])));

	const xpParts = $derived([
		{ label: L('Loggen', 'Logging'), value: playerStats.xp.entries },
		{ label: L('Prestaties', 'Achievements'), value: playerStats.xp.achievements },
		{ label: L('Actieve weken', 'Active weeks'), value: playerStats.xp.consistency },
		{ label: L('Doelen', 'Goals'), value: playerStats.xp.goals },
		{ label: L('Verschillende sporten', 'Different sports'), value: playerStats.xp.variety },
		{ label: L('Reeksen', 'Streaks'), value: playerStats.xp.streaks }
	]);
</script>

{#if !finished}
	{#each streakWarnings as warning}
		<p class="rounded-lg bg-danger-50 p-4 text-danger-800">
			{L(
				`De reeks van ${days(warning.current_streak)} loopt vandaag af als ${name} niets logt.`,
				`The ${warning.current_streak}-day streak ends today unless ${name} logs something.`
			)}
		</p>
	{/each}
{/if}

<div class="grid grid-cols-1 gap-5 md:grid-cols-2">
	<section class="card p-4 sm:p-5">
		<h2 class="mb-1 text-lg font-bold text-gray-900">{finished ? L('Zo liep het jaar', 'How the year went') : L('Hoe het nu gaat', 'How it is going')}</h2>
		<dl class="divide-y divide-gray-200">
			{#if !finished && prediction}
				{@render row(L('Prognose eindstand', 'Forecast total'), num(prediction.projected_final), L(`waarschijnlijk ${prediction.projected_low} tot ${prediction.projected_high}`, `probably ${prediction.projected_low} to ${prediction.projected_high}`))}
			{/if}
			{#if versus}{@render row(versus.label, versus.value, versus.note)}{/if}
			{#if consistency}
				{@render row(L('Weken met een log', 'Weeks with a log'), `${consistency.active} ${L('van de', 'of')} ${consistency.total}`)}
			{/if}
			{#each otherMetrics as { metric, count, goal }}
				{@render row(
					metricName(metric),
					num(count),
					goal ? L(`doel ${goal}`, `goal ${goal}`) : undefined,
					isCake(metric.name),
					metric
				)}
			{/each}
		</dl>
	</section>

	<section class="card p-4 sm:p-5">
		<div class="flex items-center gap-4">
			<span class="text-4xl">{level.emoji}</span>
			<div>
				<h2 class="text-lg font-bold text-gray-900">{L(level.nameNl, level.name)}</h2>
				<p class="text-sm text-gray-700">Level {level.level}, {num(playerStats.xp.total)} XP</p>
			</div>
		</div>
		<div class="mt-4 h-3 rounded-sm bg-gray-100" aria-hidden="true">
			<div class="h-full rounded-sm bg-solid" style="width: {playerStats.progress}%"></div>
		</div>
		<p class="mt-2 text-sm text-gray-700">
			{#if playerStats.xpToNextLevel > 0}
				{finished ? L('Kwam', 'Ended') : L('Nog', 'Another')}
				{num(playerStats.xpToNextLevel)} XP
				{finished ? L(`tekort voor level ${level.level + 1}.`, `short of level ${level.level + 1}.`) : L(`tot level ${level.level + 1}.`, `to reach level ${level.level + 1}.`)}
			{:else}
				{L('Hoger kan niet.', 'There is no higher level.')}
			{/if}
		</p>
		<details class="group mt-2">
			<summary class="flex min-h-11 items-center font-semibold text-brand-700">{L('Waar komt de XP vandaan?', 'Where does the XP come from?')}</summary>
			<dl class="divide-y divide-gray-200">
				{#each xpParts as part}
					<div class="flex justify-between py-2 text-sm"><dt class="text-gray-700">{part.label}</dt><dd class="font-bold text-gray-900">{num(part.value)}</dd></div>
				{/each}
			</dl>
		</details>
	</section>

	{#if sportCounts.length > 0}
		<section class="card p-4 sm:p-5">
			<h2 class="mb-3 text-lg font-bold text-gray-900">{L('Meest gedaan', 'Most done')}</h2>
			<PersonSportMix {sportCounts} limit={3} />
			{#if sportCounts.length > 3}
				<button type="button" class="btn btn-quiet mt-4 w-full" onclick={onShowInsights}>
					{L(`Alle ${sportCounts.length} sporten`, `All ${sportCounts.length} sports`)}
				</button>
			{/if}
		</section>
	{/if}

	{#if streakRows.length > 0}
		<section class="card p-4 sm:p-5">
			<h2 class="mb-1 text-lg font-bold text-gray-900">{finished ? L('Langste reeksen', 'Longest streaks') : L('Reeksen', 'Streaks')}</h2>
			{#each streakRows as { metric, streak } (metric.id)}
				<table class="mt-2 w-full border-t border-gray-200 text-left">
					<caption class="sr-only">{metricName(metric)}</caption>
					<thead>
						<tr class="text-sm text-gray-600">
							<th scope="col" class="w-1/2 pt-2.5 font-semibold text-gray-900">{metricName(metric)}</th>
							{#if !finished}<th scope="col" class="pt-2.5 font-normal">{L('nu', 'now')}</th>{/if}
							<th scope="col" class="pt-2.5 text-right font-normal {finished ? 'sr-only' : ''}">{L('langste', 'longest')}</th>
						</tr>
					</thead>
					<tbody>
						<tr>
							<th scope="row" class="py-1 font-normal text-gray-700">{L('Dagen op rij', 'Days in a row')}</th>
							{#if !finished}<td class="py-1">{days(streak.current_daily_streak)}</td>{/if}
							<td class="py-1 text-right font-bold text-gray-900">{days(streak.longest_daily_streak)}</td>
						</tr>
						<tr>
							<th scope="row" class="py-1 font-normal text-gray-700">{L('Weken op rij', 'Weeks in a row')}</th>
							{#if !finished}<td class="py-1">{weeks(streak.current_weekly_streak)}</td>{/if}
							<td class="py-1 text-right font-bold text-gray-900">{weeks(streak.longest_weekly_streak)}</td>
						</tr>
					</tbody>
				</table>
			{/each}
		</section>
	{/if}
</div>

{#snippet row(label: string, value: string, note?: string, cake = false, metric?: Metric)}
	<div class="flex items-baseline justify-between gap-4 py-2.5">
		<dt class="text-gray-700">{#if metric}<ActivityIcon {metric} />{/if} {label}</dt>
		<dd class="text-right">
			<strong class={cake ? 'text-berry-600' : 'text-gray-900'}>{value}</strong>
			{#if note}<span class="block text-sm text-gray-600">{note}</span>{/if}
		</dd>
	</div>
{/snippet}
