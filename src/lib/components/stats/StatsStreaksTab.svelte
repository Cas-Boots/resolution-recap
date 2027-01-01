<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { resolve } from '$app/paths';
	import { L } from '#lib/stores/locale.svelte.ts';
	import MetricChips from './MetricChips.svelte';
	import { days, formatDate, joinNames, metricLabel, monthName, weekdayName, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	let metricId = $state(data.metrics[0].id);
	const metric = $derived(data.metrics.find((m) => m.id === metricId) ?? data.metrics[0]);

	const streaks = $derived(
		[...(data.streaks[metric.id] ?? [])]
			.filter((s) => data.people.some((p) => p.id === s.person_id))
			.sort((a, b) => b.longest_daily_streak - a.longest_daily_streak || b.longest_weekly_streak - a.longest_weekly_streak)
	);
	const active = $derived(streaks.filter((s) => s.total_entries > 0));

	const weeks = (n: number) => L(n === 1 ? '1 week' : `${n} weken`, n === 1 ? '1 week' : `${n} weeks`);
	const months = (n: number) => L(n === 1 ? '1 maand' : `${n} maanden`, n === 1 ? '1 month' : `${n} months`);

	const kinds = $derived([
		{ label: L('Dagen', 'Days'), best: 'longest_daily_streak', now: 'current_daily_streak', format: days },
		{ label: L('Weken', 'Weeks'), best: 'longest_weekly_streak', now: 'current_weekly_streak', format: weeks },
		{ label: L('Maanden', 'Months'), best: 'longest_monthly_streak', now: 'current_monthly_streak', format: months }
	] as const);

	const record = (key: (typeof kinds)[number]['best']) => Math.max(0, ...streaks.map((s) => s[key]));
	/** The highest value, unless everybody has it. */
	const isRecord = (value: number, key: (typeof kinds)[number]['best']) =>
		value > 1 && value === record(key) && (streaks.length === 1 || streaks.some((s) => s[key] < value));
	const longest = $derived(record('longest_daily_streak'));
	const holders = $derived(active.filter((s) => s.longest_daily_streak === longest));

	const running = $derived(
		finished
			? []
			: active
					.map((s) => ({
						...s,
						parts: kinds.filter((k) => s[k.now] >= 2).map((k) => k.format(s[k.now]))
					}))
					.filter((s) => s.parts.length > 0)
					.sort((a, b) => b.current_daily_streak - a.current_daily_streak || b.current_weekly_streak - a.current_weekly_streak)
	);

	// The server sends English day and month names
	const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	const dayMonth = (iso: string | null) => (iso ? formatDate(iso, { day: 'numeric', month: 'short' }) : '');
</script>

{#if !finished && data.streakWarnings.length > 0}
	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold">{L('Log vandaag, anders stopt je reeks', 'Log today or your streak ends')}</h2>
		<ul class="mt-2 divide-y">
			{#each data.streakWarnings as warning}
				<li class="flex justify-between gap-3 py-2">
					<span class="font-semibold"><Avatar name={warning.person_name} emoji={warning.person_emoji} /> {warning.person_name}</span>
					<span class="text-gray-600"><ActivityIcon metric={{ name: warning.metric_name, emoji: warning.metric_emoji }} /> {days(warning.current_streak)}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<MetricChips metrics={data.metrics} bind:selected={metricId} />

{#if active.length === 0}
	<section class="card p-6">
		<h2 class="text-lg font-bold"><ActivityIcon {metric} /> {metricLabel(metric)}</h2>
		<p class="mt-1 text-gray-600">{L('Hier is dit jaar nog niets voor gelogd.', 'Nothing logged for this yet this year.')}</p>
	</section>
{:else}
	{#if longest > 1}
		<section class="rounded-xl bg-gold p-4 text-gold-ink sm:p-6">
			<h2 class="font-semibold">{L('Langste reeks van het jaar', 'Longest streak of the year')}</h2>
			<p class="mt-2 flex items-center gap-4">
				<span class="score text-6xl">{longest}</span>
				<span>
					<span class="block text-xl font-bold">{#each holders as h}<Avatar name={h.person_name} emoji={h.person_emoji} />{' '}{/each}{joinNames(holders.map((h) => h.person_name))}</span>
					<span class="block">
						{L('dagen achter elkaar', 'days in a row')}{#if holders.length === 1}, {dayMonth(holders[0].longest_daily_streak_start)}
							{L('t/m', 'to')}
							{dayMonth(holders[0].longest_daily_streak_end)}{/if}
					</span>
				</span>
			</p>
		</section>
	{/if}

	{#if running.length > 0}
		<section class="card p-4 sm:p-6">
			<h2 class="text-lg font-bold">{L('Nu bezig', 'Running now')}</h2>
			<ul class="mt-2 divide-y">
				{#each running as s (s.person_id)}
					<li class="flex justify-between gap-3 py-2.5">
						<span class="font-semibold"><Avatar name={s.person_name} emoji={s.person_emoji} /> {s.person_name}</span>
						<span class="text-right">{s.parts.join(', ')}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold">{L('Langste reeks per persoon', 'Longest streak per person')}</h2>
		<p class="text-gray-600">
			{L('Zoveel dagen, weken of maanden achter elkaar minstens één keer.', 'This many days, weeks or months in a row with at least one.')}
		</p>
		<table class="mt-3 w-full">
			<thead>
				<tr class="text-sm text-gray-600">
					<th class="pb-2 text-left font-medium">{L('Wie', 'Who')}</th>
					{#each kinds as kind}<th class="w-[4.5rem] pb-2 text-center font-medium sm:w-32">{kind.label}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each active as s (s.person_id)}
					<tr class="border-t">
						<th scope="row" class="py-1.5 text-left font-semibold">
							<a href={resolve(`person/${s.person_id}`)} class="flex min-h-9 items-center gap-1.5"><Avatar name={s.person_name} emoji={s.person_emoji} /> {s.person_name}</a>
						</th>
						{#each kinds as kind}
							{const best = $derived(isRecord(s[kind.best], kind.best))}
							<td class="p-0.5 text-center">
								<span class="flex min-h-9 items-center justify-center rounded text-lg font-bold {best ? 'bg-gold text-gold-ink' : ''}">
									{s[kind.best]}{#if best}<span class="sr-only"> ({L('record', 'record')})</span>{/if}
								</span>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</section>

	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold">{L('Vaste gewoontes', 'Habits')}</h2>
		<ul class="mt-2 divide-y">
			{#each active as s (s.person_id)}
				<li class="py-2.5">
					<span class="font-semibold"><Avatar name={s.person_name} emoji={s.person_emoji} /> {s.person_name}</span>
					<span class="block text-gray-600">
						{#if s.busiest_day && s.busiest_month && s.total_entries > 2}
							{L('Vooral op', 'Mostly on')}
							{weekdayName(DAYS.indexOf(s.busiest_day))}{L(', drukste maand', ', busiest month')}
							{monthName(MONTHS.indexOf(s.busiest_month))}.
						{/if}
						{#if s.first_entry === s.last_entry}
							{L('Alleen op', 'Only on')} {dayMonth(s.first_entry)}.
						{:else}
							{L('Eerste keer', 'First on')} {dayMonth(s.first_entry)}, {L('laatste keer', 'last on')} {dayMonth(s.last_entry)}.
						{/if}
					</span>
				</li>
			{/each}
		</ul>
		{#if active.length < streaks.length}
			<p class="border-t pt-3 text-gray-600">
				{L(`Nog niets voor ${metricLabel(metric).toLowerCase()}:`, `Nothing for ${metricLabel(metric).toLowerCase()} yet:`)}
				{joinNames(streaks.filter((s) => s.total_entries === 0).map((s) => s.person_name))}
			</p>
		{/if}
	</section>
{/if}
