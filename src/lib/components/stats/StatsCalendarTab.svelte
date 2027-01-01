<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import { seasonDayOfYear } from '#lib/seasonRules.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { formatDate, heatClass, metricTitle, monthName, parseDate, times, weekdayName, type StatsData } from './stats';

	let { data }: { data: StatsData } = $props();

	const year = $derived(data.season.year);
	const dayCount = $derived(seasonDayOfYear(year, parseDate(data.today)));
	let personId = $state<number | null>(null);
	let metricId = $state<number | null>(null);

	const metricName = $derived(data.metrics.find((m) => m.id === metricId)?.name ?? '');
	const shown = $derived(
		data.dailyStats.filter((s) => (personId === null || s.person_id === personId) && (metricId === null || s.metric_id === metricId))
	);
	const perDay = $derived.by(() => {
		const map = new Map<string, number>();
		for (const s of shown) map.set(s.date, (map.get(s.date) ?? 0) + s.count);
		return map;
	});
	const max = $derived(Math.max(1, ...perDay.values()));
	const total = $derived([...perDay.values()].reduce((a, b) => a + b, 0));
	const busiest = $derived([...perDay].filter(([, n]) => n === max));

	const iso = (month: number, day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

	/** Monday first; `offset` is the number of empty cells before the 1st. */
	const months = $derived(
		Array.from({ length: 12 }, (_, month) => ({
			month,
			offset: (new Date(year, month, 1).getDay() + 6) % 7,
			dates: Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => iso(month, i + 1))
		}))
	);

	let openMonth = $state<number | null>(null);
	let openDay = $state<string | null>(null);
	let detail: HTMLElement | undefined = $state();

	function open(month: number) {
		openMonth = month;
		openDay = null;
		requestAnimationFrame(() => detail?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
	}

	const monthTotal = (month: number) => months[month].dates.reduce((sum, d) => sum + (perDay.get(d) ?? 0), 0);
	const dayEntries = $derived(shown.filter((s) => s.date === openDay));
	const personEmoji = (id: number) => data.people.find((p) => p.id === id)?.emoji ?? '👤';
</script>

<section class="card p-4 sm:p-6">
	<div class="grid grid-cols-2 gap-3 sm:max-w-md">
		<label class="text-sm font-medium">
			{L('Wie', 'Who')}
			<select bind:value={personId} class="field mt-1">
				<option value={null}>{L('Iedereen', 'Everyone')}</option>
				{#each data.people as person (person.id)}<option value={person.id}>{person.emoji} {person.name}</option>{/each}
			</select>
		</label>
		<label class="text-sm font-medium">
			{L('Wat', 'What')}
			<select bind:value={metricId} class="field mt-1">
				<option value={null}>{L('Alles', 'Everything')}</option>
				{#each data.metrics as metric (metric.id)}<option value={metric.id}>{metricTitle(metric)}</option>{/each}
			</select>
		</label>
	</div>

	<dl class="mt-4 grid grid-cols-3 gap-3 border-t pt-4">
		<div class="flex flex-col-reverse justify-end">
			<dt class="text-sm text-gray-600">{L(`van de ${dayCount} dagen`, `of ${dayCount} days`)}</dt>
			<dd class="score text-3xl">{perDay.size}</dd>
		</div>
		<div class="flex flex-col-reverse justify-end">
			<dt class="text-sm text-gray-600">{L('keer gelogd', total === 1 ? 'log' : 'logs')}</dt>
			<dd class="score text-3xl">{total}</dd>
		</div>
		<div class="flex flex-col-reverse justify-end">
			<dt class="text-sm text-gray-600">
				{L('op de drukste dag', 'on the busiest day')}{#if busiest.length === 1}, {formatDate(busiest[0][0], { day: 'numeric', month: 'short' })}{/if}
			</dt>
			<dd class="score text-3xl">{total ? max : 0}</dd>
		</div>
	</dl>

	<p class="mt-5 text-sm text-gray-600 print:hidden">{L('Tik op een maand om de dagen te bekijken.', 'Tap a month to see its days.')}</p>
	<div class="mt-2 -mx-1.5 grid grid-cols-3 gap-y-2 sm:grid-cols-4 lg:grid-cols-6">
		{#each months as { month, offset, dates } (month)}
			<button
				type="button"
				onclick={() => open(month)}
				aria-pressed={openMonth === month}
				aria-label="{monthName(month)}: {times(monthTotal(month))}"
				class="flex flex-col rounded-lg p-1.5 text-left hover:bg-gray-50 {openMonth === month ? 'outline-2 -outline-offset-2 outline-brand-600' : ''}"
			>
				<span class="mb-1 font-semibold">{monthName(month, 'short')}</span>
				<span class="grid w-full grid-cols-7 gap-0.5">
					{#each dates as date, i (date)}
						<span class="aspect-square rounded-[3px] {heatClass(perDay.get(date) ?? 0, max, metricName)}" style:grid-column-start={i === 0 ? offset + 1 : null}
						></span>
					{/each}
				</span>
			</button>
		{/each}
	</div>

	<p class="mt-3 flex items-center justify-end gap-1.5 text-sm text-gray-600">
		{L('0 keer', 'none')}
		{#each [0, 1, 2, 3] as level}<span class="size-3.5 rounded-[3px] {heatClass(level, 3, metricName)}"></span>{/each}
		{max}
	</p>
</section>

{#if openMonth !== null}
	{const { offset, dates } = $derived(months[openMonth])}
	<section bind:this={detail} class="card scroll-mb-28 p-4 sm:max-w-lg sm:p-6">
		<div class="flex items-baseline justify-between gap-3">
			<h2 class="text-lg font-bold first-letter:uppercase">{monthName(openMonth)} {year}</h2>
			<p class="text-sm text-gray-600">{times(monthTotal(openMonth))}</p>
		</div>
		<div class="mt-3 grid grid-cols-7 gap-1 text-center text-sm">
			{#each Array(7) as _, day}<span class="text-gray-600">{weekdayName(day, 'short')}</span>{/each}
			{#each dates as date, i (date)}
				{const count = $derived(perDay.get(date) ?? 0)}
				<button
					type="button"
					aria-pressed={openDay === date}
					aria-label="{formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}: {times(count)}"
					onclick={() => (openDay = date)}
					style:grid-column-start={i === 0 ? offset + 1 : null}
					class="min-h-11 rounded {heatClass(count, max, metricName)} {openDay === date ? 'outline-3 outline-gray-900' : ''}"
				>
					{i + 1}
				</button>
			{/each}
		</div>
		<div class="mt-4 border-t pt-3" aria-live="polite">
			{#if openDay === null}
				<p class="text-gray-600">{L('Tik op een dag om te zien wie er wat deed.', 'Tap a day to see who did what.')}</p>
			{:else}
				<h3 class="font-bold first-letter:uppercase">{formatDate(openDay, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
				{#if dayEntries.length === 0}
					<p class="mt-1 text-gray-600">{L('Niets gelogd.', 'Nothing logged.')}</p>
				{:else}
					<ul class="mt-1">
						{#each dayEntries as entry (`${entry.person_id}-${entry.metric_id}`)}
							<li class="flex justify-between gap-3 py-1">
								<span>{personEmoji(entry.person_id)} {entry.person_name}</span>
								<span>
									<ActivityIcon metric={{ name: entry.metric_name, emoji: data.metrics.find((m) => m.id === entry.metric_id)?.emoji }} />
									{times(entry.count)}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</div>
	</section>
{/if}
