<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { resolve } from '$app/paths';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { days, times, weekdayName, type StatsData } from './stats';

	let { data }: { data: StatsData } = $props();

	// dayIndex counts from Sunday; the week here starts on Monday
	const week = $derived(
		[...data.dayOfWeekStats].map((d) => ({ ...d, day: (d.dayIndex + 6) % 7 })).sort((a, b) => a.day - b.day)
	);
	const maxDay = $derived(Math.max(1, ...week.map((d) => d.count)));
	const busiest = $derived(week.filter((d) => d.count === maxDay));

	const consistency = $derived(
		data.consistencyScores
			// In the first days of a year the server can count one week more than has passed
			.map((s) => ({ ...s, active: Math.min(s.active_weeks, s.total_weeks) }))
			.sort((a, b) => b.active - a.active || b.weeks_with_4plus - a.weeks_with_4plus)
	);

	const kinds = $derived([
		{ type: 'best_day', label: L('Dag', 'Day') },
		{ type: 'best_week', label: L('Week', 'Week') },
		{ type: 'best_month', label: L('Maand', 'Month') }
	] as const);
	const bests = $derived(
		data.people
			.map((person) => ({
				...person,
				values: kinds.map((k) => data.personalBests[person.id]?.find((b) => b.type === k.type)?.value ?? 0)
			}))
			.filter((p) => p.values[0] > 0)
			.sort((a, b) => b.values[2] - a.values[2] || b.values[1] - a.values[1])
	);
	/** The highest value, unless everybody has it. */
	function isRecord(value: number, kind: number): boolean {
		const all = bests.map((p) => p.values[kind]);
		return value === Math.max(...all) && value !== Math.min(...all);
	}
</script>

<p class="text-gray-600">{L('Sport en taart samen geteld.', 'Sport and cake counted together.')}</p>

<div class="grid items-start gap-5 md:grid-cols-2">
	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold first-letter:uppercase">
			{#if busiest.length === 1}
				{L(`${weekdayName(busiest[0].day)} is de drukste dag`, `${weekdayName(busiest[0].day)} is the busiest day`)}
			{:else}
				{L('Per dag van de week', 'By day of the week')}
			{/if}
		</h2>
		<ul class="mt-3 space-y-2">
			{#each week as day (day.day)}
				<li class="grid grid-cols-[2rem_1fr_5.5rem] items-center gap-2">
					<span>{weekdayName(day.day, 'short')}</span>
					<span class="block h-5 rounded-r {day.count === maxDay ? 'bg-solid' : 'bg-brand-300'}" style:width="{(day.count / maxDay) * 100}%"></span>
					<span class="text-right"><b>{day.count}</b> <span class="text-sm text-gray-600">({day.percentage}%)</span></span>
				</li>
			{/each}
		</ul>
	</section>

	<section class="card p-4 sm:p-6">
		<h2 class="text-lg font-bold">{L('Meeste op één dag, week en maand', 'Most in one day, week and month')}</h2>
		<table class="mt-2 w-full">
			<thead>
				<tr class="text-sm text-gray-600">
					<th class="pb-2 text-left font-medium">{L('Wie', 'Who')}</th>
					{#each kinds as kind}<th class="w-[4.25rem] pb-2 text-center font-medium">{kind.label}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each bests as person (person.id)}
					<tr class="border-t">
						<th scope="row" class="py-1 text-left font-semibold">
							<a href={resolve(`person/${person.id}`)} class="flex min-h-9 items-center gap-1.5"><Avatar name={person.name} emoji={person.emoji} /> {person.name}</a>
						</th>
						{#each person.values as value, i}
							<td class="p-0.5 text-center">
								<span class="flex min-h-9 items-center justify-center rounded text-lg font-bold {isRecord(value, i) ? 'bg-gold text-gold-ink' : ''}">
									{value}{#if isRecord(value, i)}<span class="sr-only"> ({L('record', 'record')})</span>{/if}
								</span>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</section>

	<section class="card p-4 sm:p-6 md:col-span-2">
		<h2 class="text-lg font-bold">{L('Hoe regelmatig', 'How regular')}</h2>
		<p class="text-gray-600">{L('Het aantal weken waarin iemand minstens één keer logde.', 'The number of weeks with at least one log.')}</p>
		<ul class="mt-2 gap-x-10 md:grid md:grid-cols-2">
			{#each consistency as s (s.person_id)}
				<li class="border-t py-3">
					<span class="flex items-baseline justify-between gap-3">
						<span class="font-semibold"><Avatar name={s.person_name} emoji={s.person_emoji} /> {s.person_name}</span>
						<span class="text-gray-600">
							<span class="score text-xl text-gray-900">{s.active}</span>
							{L(`van ${s.total_weeks} ${s.total_weeks === 1 ? 'week' : 'weken'}`, `of ${s.total_weeks} ${s.total_weeks === 1 ? 'week' : 'weeks'}`)}
						</span>
					</span>
					<span class="my-2 block h-2 rounded-r bg-gray-100">
						<span class="block h-full rounded-r bg-solid" style:width="{(s.active / s.total_weeks) * 100}%"></span>
					</span>
					<span class="block text-sm text-gray-600">
						{#if s.weeks_with_4plus > 0}
							{L(
								`${s.weeks_with_4plus} ${s.weeks_with_4plus === 1 ? 'week' : 'weken'} met ${times(4)} of meer.`,
								`${s.weeks_with_4plus} ${s.weeks_with_4plus === 1 ? 'week' : 'weeks'} with 4 or more.`
							)}
						{/if}
						{#if s.longest_gap_days > 1}
							{L(`Langste pauze: ${days(s.longest_gap_days)}.`, `Longest break: ${days(s.longest_gap_days)}.`)}
						{/if}
					</span>
				</li>
			{/each}
		</ul>
	</section>
</div>
