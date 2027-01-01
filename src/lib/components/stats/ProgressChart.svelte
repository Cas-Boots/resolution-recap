<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { daysInYear, seasonDayOfYear } from '#lib/seasonRules.ts';
	import { isCake } from '#lib/metrics.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import MetricChips from './MetricChips.svelte';
	import { formatDate, metricLabel, monthName, parseDate, rankPeople, type StatsData } from './stats';

	let { data, finished }: { data: StatsData; finished: boolean } = $props();

	const year = $derived(data.season.year);
	const totalDays = $derived(daysInYear(year));
	const lastDay = $derived(finished ? totalDays : seasonDayOfYear(year, parseDate(data.today)));

	let metricId = $state(data.metrics[0].id);
	const metric = $derived(data.metrics.find((m) => m.id === metricId) ?? data.metrics[0]);
	const ranking = $derived(rankPeople(data.stats, metric.id));

	let chosenPerson = $state<number | null>(null);
	const highlighted = $derived(chosenPerson ?? ranking[0].id);

	const dayOf = (iso: string) => Math.round((parseDate(iso).getTime() - new Date(year, 0, 1).getTime()) / 86400000) + 1;

	/** Running total per day; index 0 is the start of the year. */
	const series = $derived(
		ranking.map((person) => {
			const totals = new Array<number>(lastDay + 1).fill(0);
			for (const stat of data.dailyStats) {
				const day = dayOf(stat.date);
				if (stat.person_id === person.id && stat.metric_id === metric.id && day >= 1 && day <= lastDay) totals[day] += stat.count;
			}
			for (let i = 1; i <= lastDay; i++) totals[i] += totals[i - 1];
			return { ...person, totals };
		})
	);
	const highest = $derived(Math.max(...series.map((s) => s.totals[lastDay])));
	// Early in the year a far-away goal would press all lines flat, so it appears once it comes into reach
	const goal = $derived.by(() => {
		const target = data.goals.find((g) => g.person_id === highlighted && g.metric_id === metric.id)?.target;
		return target && target <= highest * 1.5 ? target : null;
	});

	// Layout
	const HEIGHT = 280;
	const TOP = 12;
	const BOTTOM = HEIGHT - 26;
	const LEFT = 32;
	const LABELS = 92;
	let width = $state(340);
	const right = $derived(Math.max(LEFT + 50, width - LABELS));

	const max = $derived(Math.max(goal ?? 0, 4, highest));
	const step = $derived([1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => max / s <= 5) ?? 1000);
	const ticks = $derived(Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step));
	const top = $derived(ticks[ticks.length - 1]);

	// A running season fills the width with the part of the year that is over
	const span = $derived(finished ? totalDays : Math.max(28, lastDay));
	const x = $derived((day: number) => LEFT + (day / span) * (right - LEFT));
	const y = $derived((value: number) => BOTTOM - (value / top) * (BOTTOM - TOP));

	const months = $derived.by(() => {
		const starts = Array.from({ length: 12 }, (_, m) => ({ m, day: Math.round((Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000) }));
		const visible = starts.filter((s) => s.day < span);
		const every = visible.length > 6 && width < 600 ? 3 : 1;
		return visible.filter((_, i) => i % every === 0);
	});

	function path(totals: number[]): string {
		let d = `M${x(0)},${y(0)}`;
		for (let i = 1; i <= lastDay; i++) {
			// Flat until the day something was logged
			if (totals[i] !== totals[i - 1]) d += `L${x(i - 1).toFixed(1)},${y(totals[i - 1]).toFixed(1)}L${x(i).toFixed(1)},${y(totals[i]).toFixed(1)}`;
		}
		return `${d}L${x(lastDay).toFixed(1)},${y(totals[lastDay]).toFixed(1)}`;
	}

	// Names at the end of each line, pushed apart where lines end close together
	const labels = $derived.by(() => {
		const GAP = 17;
		const list = [...series]
			.sort((a, b) => b.totals[lastDay] - a.totals[lastDay])
			.map((s) => ({ id: s.id, name: s.name, emoji: s.emoji, y: y(s.totals[lastDay]) }));
		for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + GAP);
		const overflow = list.length ? list[list.length - 1].y - BOTTOM : 0;
		if (overflow > 0) {
			list[list.length - 1].y = BOTTOM;
			for (let i = list.length - 2; i >= 0; i--) list[i].y = Math.min(list[i].y, list[i + 1].y - GAP);
		}
		return list;
	});

	let pickedDay = $state<number | null>(null);
	const day = $derived(Math.min(pickedDay ?? lastDay, lastDay));
	const standing = $derived(series.map((s) => ({ ...s, value: s.totals[day] })).sort((a, b) => b.value - a.value));
	const dayLabel = $derived(formatDate(`${year}-01-${String(day).padStart(2, '0')}`));

	function pick(event: PointerEvent & { currentTarget: SVGSVGElement }) {
		const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
		pickedDay = Math.min(lastDay, Math.max(1, Math.round(((at - LEFT) / (right - LEFT)) * span)));
	}

	const line = $derived(isCake(metric.name) ? 'var(--color-berry-600)' : 'var(--color-brand-600)');
</script>

<section class="card p-4 sm:p-6">
	<h2 class="text-lg font-bold">{L('Verloop van het jaar', 'How the year unfolded')}</h2>
	<div class="mt-3"><MetricChips metrics={data.metrics} bind:selected={metricId} /></div>

	<label class="mt-4 flex items-center gap-3">
		<span class="text-gray-600">{L('Licht uit', 'Highlight')}</span>
		<select class="field max-w-48" value={highlighted} onchange={(e) => (chosenPerson = Number(e.currentTarget.value))}>
			{#each ranking as person (person.id)}<option value={person.id}>{person.emoji} {person.name}</option>{/each}
		</select>
	</label>

	<div class="mt-4" bind:clientWidth={width}>
		<svg
			{width}
			height={HEIGHT}
			class="block max-w-full touch-pan-y"
			role="img"
			aria-label={L(
				`Lijngrafiek: oplopend totaal per persoon voor ${metricLabel(metric).toLowerCase()}`,
				`Line chart: running total per person for ${metricLabel(metric).toLowerCase()}`
			)}
			onpointermove={pick}
			onpointerdown={pick}
		>
			{#each ticks as tick}
				<line x1={LEFT} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--color-gray-200)" />
				<text x={LEFT - 6} y={y(tick) + 4} text-anchor="end" class="fill-gray-600 text-xs">{tick}</text>
			{/each}
			{#each months as { m, day: start } (m)}
				<text x={x(start)} y={HEIGHT - 6} class="fill-gray-600 text-xs">{monthName(m, 'short')}</text>
			{/each}

			{#each series.filter((s) => s.id !== highlighted) as s (s.id)}
				<path d={path(s.totals)} fill="none" stroke="var(--color-gray-400)" stroke-opacity="0.6" stroke-width="2" stroke-linejoin="round" />
			{/each}
			{#if goal}
				<line x1={LEFT} x2={right} y1={y(goal)} y2={y(goal)} stroke={line} stroke-dasharray="5 4" />
				<text x={LEFT + 4} y={y(goal) > TOP + 16 ? y(goal) - 5 : y(goal) + 15} class="fill-gray-700 text-xs">{L('doel', 'goal')} {goal}</text>
			{/if}
			{#each series.filter((s) => s.id === highlighted) as s (s.id)}
				<path d={path(s.totals)} fill="none" stroke={line} stroke-width="3" stroke-linejoin="round" />
				{#if pickedDay !== null}
					<line x1={x(day)} x2={x(day)} y1={TOP} y2={BOTTOM} stroke="var(--color-gray-500)" />
				{/if}
				<circle cx={x(day)} cy={y(s.totals[day])} r="5" fill={line} stroke="var(--color-surface)" stroke-width="2" />
			{/each}
			{#each labels as label (label.id)}
				<text x={right + 10} y={label.y + 4} class={label.id === highlighted ? 'fill-gray-900 text-[13px] font-bold' : 'fill-gray-600 text-[13px]'}>
					{label.emoji} {label.name}
				</text>
			{/each}
		</svg>
	</div>

	<label class="mt-3 flex items-center gap-3 print:hidden">
		<span class="text-gray-600">{L('Dag', 'Day')}</span>
		<input
			type="range"
			min="1"
			max={lastDay}
			value={day}
			oninput={(e) => (pickedDay = Number(e.currentTarget.value))}
			aria-valuetext={dayLabel}
			class="min-h-11 flex-1"
			style:accent-color="var(--color-solid)"
		/>
	</label>
	<p class="font-semibold">{L('Stand op', 'Ranking on')} {dayLabel}</p>
	<ol class="mt-1 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
		{#each standing as person (person.id)}
			<li class="flex justify-between gap-2 border-t py-1.5">
				<span class="truncate"><Avatar name={person.name} emoji={person.emoji} /> {person.name}</span><b>{person.value}</b>
			</li>
		{/each}
	</ol>
</section>
