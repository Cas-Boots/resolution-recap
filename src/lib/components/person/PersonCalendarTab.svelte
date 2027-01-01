<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import type { EntryWithNames, Metric } from '#lib/server/db/index.ts';
	import X from '@lucide/svelte/icons/x';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { isCake } from '#lib/metrics.ts';
	import { daysInYear } from '#lib/seasonRules.ts';
	import { day, firstTag, monthName, sport, weekdayName } from './text';

	interface Props {
		calendarData: Record<string, { total: number; byMetric: Record<string, number> }>;
		entries: EntryWithNames[];
		metrics: Metric[];
		year: number;
	}

	let { calendarData, entries, metrics, year }: Props = $props();

	let filter = $state<string | null>(null);
	const berry = $derived(filter !== null && isCake(filter));
	const metricName = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.name_nl);

	const months = $derived(
		Array.from({ length: 12 }, (_, month) => {
			const first = new Date(Date.UTC(year, month, 1));
			const length = month === 1 ? daysInYear(year) - 337 : new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
			const days = Array.from({ length }, (_, i) => {
				const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
				const byMetric = calendarData[date]?.byMetric ?? {};
				const cake = Object.keys(byMetric).some((name) => isCake(name));
				const count = filter
					? (byMetric[filter] ?? 0)
					: Object.entries(byMetric).reduce((sum, [name, n]) => sum + (isCake(name) ? 0 : n), 0);
				return { date, count, dot: filter === null && cake };
			});
			const total = entries.filter((e) => Number(e.entry_date.slice(5, 7)) === month + 1 && (!filter || e.metric_name === filter)).length;
			return { month, offset: (first.getUTCDay() + 6) % 7, days, total };
		})
	);

	const GREEN = ['bg-gray-100', 'bg-brand-200', 'bg-brand-400', 'bg-brand-700'];
	const BERRY = ['bg-gray-100', 'bg-berry-200', 'bg-berry-400', 'bg-berry-700'];
	const scale = $derived(berry ? BERRY : GREEN);

	let dialog: HTMLDialogElement | undefined = $state();
	let openMonth = $state(0);
	const openDays = $derived.by(() => {
		const byDate = new Map<string, EntryWithNames[]>();
		for (const entry of entries) {
			if (Number(entry.entry_date.slice(5, 7)) !== openMonth + 1 || (filter && entry.metric_name !== filter)) continue;
			byDate.set(entry.entry_date, [...(byDate.get(entry.entry_date) ?? []), entry]);
		}
		return [...byDate].sort(([a], [b]) => a.localeCompare(b));
	});

	function describe(entry: EntryWithNames): string {
		const tag = firstTag(entry.tags);
		if (tag) return sport(tag).name;
		const metric = metrics.find((m) => m.id === entry.metric_id);
		return metric ? metricName(metric) : entry.metric_name;
	}
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold text-gray-900">{L('Het jaar in één oogopslag', 'The year at a glance')}</h2>
	<p class="text-sm text-gray-700">{L('Tik op een maand om te zien wat er op welke dag gelogd is.', 'Tap a month to see what was logged on which day.')}</p>

	<div class="mt-3 flex flex-wrap gap-2">
		<button type="button" class="chip" aria-pressed={filter === null} onclick={() => (filter = null)}>{L('Alles', 'Everything')}</button>
		{#each metrics as metric (metric.id)}
			<button type="button" class="chip" aria-pressed={filter === metric.name} onclick={() => (filter = metric.name)}>{metricName(metric)}</button>
		{/each}
	</div>

	<div class="-mx-2 mt-4 grid grid-cols-2 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
		{#each months as m (m.month)}
			<button
				type="button"
				class="flex flex-col rounded-lg p-2 text-left enabled:hover:bg-gray-50"
				disabled={m.total === 0}
				aria-label="{monthName(m.month)}: {m.total} {m.total === 1 ? L('log', 'entry') : L('logs', 'entries')}"
				onclick={() => {
					openMonth = m.month;
					dialog?.showModal();
				}}
			>
				<span class="mb-1.5 flex h-6 items-baseline justify-between">
					<span class="font-semibold text-gray-900">{monthName(m.month)}</span>
					{#if m.total > 0}<span class="text-sm text-gray-700">{m.total}</span>{/if}
				</span>
				<span class="grid grid-cols-7 gap-0.5">
					{#each m.days as d, i (d.date)}
						<span
							class="relative aspect-square rounded-[3px] {scale[Math.min(d.count, 3)]}"
							style={i === 0 ? `grid-column-start: ${m.offset + 1}` : ''}
						>
							{#if d.dot}<span class="absolute inset-0 m-auto size-2 rounded-full bg-cake ring-1 ring-surface"></span>{/if}
						</span>
					{/each}
				</span>
			</button>
		{/each}
	</div>

	<ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 pt-3 text-sm text-gray-700">
		{#each [L('1 keer', 'once'), L('2 keer', 'twice'), L('3 keer of vaker', '3 times or more')] as label, i}
			<li><span class="mr-1.5 inline-block size-3.5 rounded-[3px] align-[-2px] {scale[i + 1]}"></span>{label}</li>
		{/each}
		{#if filter === null && metrics.some((m) => isCake(m.name))}
			<li><span class="mr-1.5 inline-block size-2.5 rounded-full bg-cake"></span>{L('taart', 'cake')}</li>
		{/if}
	</ul>
</section>

<dialog
	bind:this={dialog}
	aria-labelledby="month-title"
	onclick={(e) => e.target === dialog && dialog?.close()}
	class="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-surface p-0 text-gray-800 backdrop:bg-black/60"
>
	<div class="p-5">
		<div class="mb-2 flex items-center justify-between gap-3">
			<h2 id="month-title" class="text-xl font-bold text-gray-900 first-letter:uppercase">{monthName(openMonth)} {year}</h2>
			<button type="button" class="-mr-2 grid size-11 place-items-center rounded-lg hover:bg-gray-100" aria-label={L('Sluiten', 'Close')} onclick={() => dialog?.close()}>
				<X size={22} aria-hidden="true" />
			</button>
		</div>
		<ul class="divide-y divide-gray-200">
			{#each openDays as [date, list] (date)}
				<li class="flex gap-4 py-2.5">
					<span class="w-14 shrink-0 text-gray-600">{weekdayName((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7)} {day(date, { day: 'numeric' })}</span>
					<span class="flex flex-wrap gap-x-4 gap-y-1 text-gray-900">{#each list as entry (entry.id)}<span><ActivityIcon sport={firstTag(entry.tags)} metric={{ name: entry.metric_name, emoji: metrics.find((m) => m.id === entry.metric_id)?.emoji }} /> {describe(entry)}</span>{/each}</span>
				</li>
			{/each}
		</ul>
	</div>
</dialog>
