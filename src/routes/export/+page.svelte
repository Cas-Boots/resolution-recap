<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { base } from '$app/paths';
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { translateMetric } from '$lib/i18n';
	import { metricEmoji } from '$lib/metrics';
	import { canonicalSportTag, findSport } from '$lib/sports';
	import { getDateLocale, getLocale, getT, L } from '$lib/stores/locale.svelte';
	import Download from '@lucide/svelte/icons/download';
	import Printer from '@lucide/svelte/icons/printer';

	let { data }: { data: PageData } = $props();

	const person = $derived(data.people.find((p) => p.id === data.selectedPersonId));
	const year = $derived(data.season?.year ?? 0);

	type Metric = PageData['metrics'][number];
	const label = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.name_nl);
	const countOf = (personId: number, metricId: number) => data.stats.find((s) => s.person_id === personId && s.metric_id === metricId)?.count ?? 0;
	const goalOf = (personId: number, metricId: number) => data.goals.find((g) => g.person_id === personId && g.metric_id === metricId)?.target ?? null;

	// Most workouts first
	const everyone = $derived([...data.people].sort((a, b) => countOf(b.id, data.metrics[0]?.id) - countOf(a.id, data.metrics[0]?.id)));

	const monthName = (index: number) => new Intl.DateTimeFormat(getDateLocale(), { month: 'long' }).format(new Date(2026, index, 1));
	const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
	// The server gives the best day and month as English names
	const ENGLISH_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const dayName = (english: string) => new Intl.DateTimeFormat(getDateLocale(), { weekday: 'long' }).format(new Date(2026, 1, 1 + ENGLISH_DAYS.indexOf(english)));
	const englishMonth = (english: string) => new Date(`${english} 1, 2026`).getMonth();

	const records = $derived(
		person
			? data.metrics.flatMap((metric) => {
					const streak = data.streaks[metric.id]?.find((s) => s.person_id === person.id);
					if (!streak || streak.total_entries === 0) return [];
					const rows: [string, string][] = [];
					if (streak.longest_daily_streak > 1) rows.push([L('Langste reeks', 'Longest streak'), L(`${streak.longest_daily_streak} dagen op rij`, `${streak.longest_daily_streak} days in a row`)]);
					if (streak.longest_weekly_streak > 1) rows.push([L('Weken op rij', 'Weeks in a row'), String(Math.min(52, streak.longest_weekly_streak))]);
					if (streak.busiest_day) rows.push([L('Vaakst op', 'Most often on'), dayName(streak.busiest_day)]);
					if (streak.busiest_month) rows.push([L('Beste maand', 'Best month'), monthName(englishMonth(streak.busiest_month))]);
					return [{ metric, rows }];
				})
			: []
	);

	const monthCount = (month: number, metricId: number) =>
		data.monthly.find((m) => m.person_id === person?.id && m.metric_id === metricId && m.month === `${year}-${String(month + 1).padStart(2, '0')}`)?.count ?? 0;

	function select(id: number | null) {
		void goto(`${base}/export${id ? `?person=${id}` : ''}`, { replaceState: true, noScroll: true, keepFocus: true });
	}

	function downloadCsv() {
		const t = getT();
		const sportName = (tags: string | null) => {
			if (!tags) return '';
			const sport = findSport(canonicalSportTag(tags));
			return sport ? (t.sports[sport.translationKey] ?? sport.englishLabel) : tags;
		};
		const metricName = (name: string) => {
			const metric = data.metrics.find((m) => m.name === name);
			return metric ? label(metric) : name;
		};
		const rows = [
			[L('Datum', 'Date'), L('Naam', 'Name'), L('Wat', 'What'), L('Sport', 'Sport'), L('Notitie', 'Note')],
			...data.entries.map((e) => [e.entry_date, e.person_name, metricName(e.metric_name), sportName(e.tags), e.notes ?? ''])
		];
		// A cell that starts with = + - or @ would run as a formula in a spreadsheet
		const cell = (value: string) => `"${(/^[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
		// Dutch Excel expects semicolons; the byte order mark keeps accents intact
		const csv = '\ufeff' + rows.map((row) => row.map(cell).join(L(';', ','))).join('\r\n');
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = `recap-${year}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<PageHeader
	title={L('Exporteren', 'Export')}
	subtitle={L('Print een jaaroverzicht of open alle logs in Excel.', 'Print a yearly overview or open all entries in Excel.')}
>
	{#snippet actions()}
		{#if data.entries.length > 0}
			<button type="button" onclick={() => window.print()} class="on-field"><Printer size={18} aria-hidden="true" />{L('Printen', 'Print')}</button>
			<button type="button" onclick={downloadCsv} class="on-field"><Download size={18} aria-hidden="true" />{L('Excel (CSV)', 'Excel (CSV)')}</button>
		{/if}
	{/snippet}
</PageHeader>

{#snippet amount(count: number, goal: number | null)}
	<span class="font-bold">{count}</span>{#if goal}<span class="text-gray-600">{' '}{L(`van ${goal}`, `of ${goal}`)}</span>{/if}
{/snippet}

{#if !data.season}
	<p class="card p-5">{L('Er is nog geen seizoen. De beheerder kan er een aanmaken.', 'There is no season yet. A manager can create one.')}</p>
{:else if data.entries.length === 0}
	<div class="card p-5">
		<h2 class="text-lg font-bold">{L(`In ${year} is nog niets gelogd`, `Nothing has been logged in ${year} yet`)}</h2>
		<p class="mt-1 text-gray-600">{L('Kies bovenaan een vorig jaar om dat te printen of te downloaden.', 'Choose an earlier year at the top to print or download it.')}</p>
	</div>
{:else}
	<div class="print:hidden flex flex-wrap gap-2 mb-5" role="group" aria-label={L('Overzicht van', 'Overview of')}>
		<button type="button" class="chip" aria-pressed={!person} onclick={() => select(null)}>{L('Iedereen', 'Everyone')}</button>
		{#each data.people as p (p.id)}
			<button type="button" class="chip" aria-pressed={person?.id === p.id} onclick={() => select(p.id)}><Avatar name={p.name} emoji={p.emoji} /> {p.name}</button>
		{/each}
	</div>

	<article class="report card p-4 sm:p-6 space-y-7">
		{#if !person}
			<h2 class="text-2xl font-extrabold">{L(`Het jaar ${year}`, `The year ${year}`)}</h2>
			<table class="w-full">
				<thead>
					<tr class="border-b text-left text-sm">
						<th scope="col" class="py-2 pr-3">{L('Naam', 'Name')}</th>
						{#each data.metrics as metric (metric.id)}<th scope="col" class="py-2 pl-3 text-right">{label(metric)}</th>{/each}
					</tr>
				</thead>
				<tbody class="divide-y">
					{#each everyone as p (p.id)}
						<tr>
							<th scope="row" class="py-3 pr-3 text-left font-semibold"><Avatar name={p.name} emoji={p.emoji} /> {p.name}</th>
							{#each data.metrics as metric (metric.id)}
								<td class="py-3 pl-3 text-right">{@render amount(countOf(p.id, metric.id), goalOf(p.id, metric.id))}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr class="border-t-2 border-gray-300">
						<th scope="row" class="py-3 pr-3 text-left">{L('Samen', 'Together')}</th>
						{#each data.metrics as metric (metric.id)}
							<td class="py-3 pl-3 text-right font-bold">{data.people.reduce((sum, p) => sum + countOf(p.id, metric.id), 0)}</td>
						{/each}
					</tr>
				</tfoot>
			</table>
		{:else}
			<h2 class="text-2xl font-extrabold">{person.emoji} {L(`Het jaar ${year} van ${person.name}`, `${person.name}'s ${year}`)}</h2>

			<dl class="flex flex-wrap gap-x-10 gap-y-5">
				{#each data.metrics as metric (metric.id)}
					{const count = $derived(countOf(person.id, metric.id))}
					{const goal = $derived(goalOf(person.id, metric.id))}
					<div>
						<dt class="text-sm text-gray-600">{metricEmoji(metric.name, metric.emoji)} {label(metric)}</dt>
						<dd>
							<span class="score text-4xl">{count}</span>
							{#if goal}<p class="text-sm text-gray-700">{count >= goal ? L(`Doel van ${goal} gehaald`, `Reached the goal of ${goal}`) : L(`Doel: ${goal}`, `Goal: ${goal}`)}</p>{/if}
						</dd>
					</div>
				{/each}
			</dl>

			{#if records.length > 0}
				<div class="grid sm:grid-cols-2 print:grid-cols-2 gap-x-10 gap-y-6">
					{#each records as { metric, rows } (metric.id)}
						<section class="break-inside-avoid">
							<h3 class="font-bold">{label(metric)}</h3>
							<dl class="divide-y">
								{#each rows as [name, value]}
									<div class="py-2 flex justify-between gap-3"><dt class="text-gray-600">{name}</dt><dd class="font-semibold text-right">{value}</dd></div>
								{/each}
							</dl>
						</section>
					{/each}
				</div>

				<section class="break-inside-avoid">
					<h3 class="font-bold">{L('Per maand', 'By month')}</h3>
					<table class="w-full text-sm">
						<thead>
							<tr class="border-b">
								<th scope="col" class="py-2 text-left">{L('Maand', 'Month')}</th>
								{#each data.metrics as metric (metric.id)}<th scope="col" class="py-2 pl-3 text-right">{label(metric)}</th>{/each}
							</tr>
						</thead>
						<tbody class="divide-y">
							{#each { length: 12 } as _, month}
								<tr>
									<th scope="row" class="py-1.5 text-left font-normal">{capital(monthName(month))}</th>
									{#each data.metrics as metric (metric.id)}
										{const count = $derived(monthCount(month, metric.id))}
										<td class="py-1.5 pl-3 text-right {count ? 'font-semibold' : 'text-gray-500'}">{count || '–'}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			{:else}
				<p class="text-gray-600">{L(`${person.name} heeft in ${year} nog niets gelogd.`, `${person.name} has not logged anything in ${year} yet.`)}</p>
			{/if}
		{/if}
	</article>
{/if}

<style>
	@media print {
		/* Black on white, also when the app is in dark mode */
		:global(html),
		:global(html body) {
			background: #fff !important;
			color: #000 !important;
			color-scheme: light;
		}
		:global(main) {
			max-width: none !important;
			padding: 0 !important;
		}
		.report {
			padding: 0;
			background: #fff;
		}
		.report,
		.report :global(*) {
			color: #000 !important;
			border-color: #999 !important;
		}
	}
</style>
