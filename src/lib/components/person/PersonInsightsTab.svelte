<script lang="ts">
	import type { Metric, PersonalBest } from '#lib/server/db/index.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import PersonProgressChart from './PersonProgressChart.svelte';
	import PersonSportMix from './PersonSportMix.svelte';
	import PersonDayOfWeek from './PersonDayOfWeek.svelte';
	import { day, days, num } from './text';

	interface Props {
		/** False when the overview already has the chart with the forecast */
		progress: boolean;
		sportDates: string[];
		year: number;
		lastDay: number;
		sportGoal: number | null;
		name: string;
		sportCounts: { tag: string; count: number }[];
		calendarData: Record<string, { total: number; byMetric: Record<string, number> }>;
		personalBests: PersonalBest[];
		metrics: Metric[];
	}

	let { progress, sportDates, year, lastDay, sportGoal, name, sportCounts, calendarData, personalBests, metrics }: Props = $props();

	const short = (date: string) => day(date, { day: 'numeric', month: 'short' });
	const logs = (count: number) => `${num(count)} ${count === 1 ? L('log', 'entry') : L('logs', 'entries')}`;

	// The server writes the period into an English sentence; read the dates back out of it
	const bests = $derived(
		personalBests.flatMap((best) => {
			if (best.type === 'best_day' && best.date) {
				return [{ label: L('Drukste dag', 'Busiest day'), value: logs(best.value), when: short(best.date) }];
			}
			if (best.type === 'best_week') {
				const match = best.details?.match(/(\d{4})-W(\d{2})/);
				if (!match) return [];
				// SQLite's %W: week 1 starts on the first Monday, the days before it are week 0
				const january = new Date(Date.UTC(Number(match[1]), 0, 1));
				const firstMonday = 1 + ((8 - january.getUTCDay()) % 7);
				const monday = new Date(Date.UTC(Number(match[1]), 0, firstMonday + (Number(match[2]) - 1) * 7));
				const start = monday < january ? january : monday;
				return [{ label: L('Drukste week', 'Busiest week'), value: logs(best.value), when: `${L('vanaf', 'from')} ${short(start.toISOString())}` }];
			}
			if (best.type === 'best_month') {
				const month = best.details?.match(/\d{4}-\d{2}/)?.[0];
				if (!month) return [];
				return [{ label: L('Drukste maand', 'Busiest month'), value: logs(best.value), when: day(`${month}-01`, { month: 'long' }) }];
			}
			if (best.type === 'longest_gap') {
				const [from, to] = best.details?.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
				if (!from || !to) return [];
				return [{ label: L('Langste pauze', 'Longest break'), value: days(best.value), when: `${short(from)} ${L('tot', 'to')} ${short(to)}` }];
			}
			return [];
		})
	);
</script>

{#if Object.keys(calendarData).length === 0}
	<section class="card p-6 text-center">
		<h2 class="text-lg font-bold text-gray-900">{L('Nog geen cijfers', 'No numbers yet')}</h2>
		<p class="mt-1 text-gray-700">{L(`Zodra ${name} iets logt, zie je hier het verloop door het jaar.`, `Once ${name} logs something, you'll see the progress through the year here.`)}</p>
	</section>
{:else}
	<div class="grid grid-cols-1 gap-5 md:grid-cols-2">
		{#if progress && sportDates.length > 0}
			<section class="card p-4 sm:p-5 md:col-span-2">
				<h2 class="mb-1 text-lg font-bold text-gray-900">{L('Sporten door het jaar', 'Workouts through the year')}</h2>
				<PersonProgressChart dates={sportDates} {year} {lastDay} goal={sportGoal} {name} />
			</section>
		{/if}

		{#if sportCounts.length > 0}
			<section class="card p-4 sm:p-5 md:row-span-2">
				<h2 class="mb-3 text-lg font-bold text-gray-900">{L('Alle sporten', 'All sports')}</h2>
				<PersonSportMix {sportCounts} />
			</section>
		{/if}

		<section class="card p-4 sm:p-5">
			<h2 class="mb-1 text-lg font-bold text-gray-900">{L('Dagen van de week', 'Days of the week')}</h2>
			<PersonDayOfWeek {calendarData} {metrics} />
		</section>

		{#if bests.length > 0}
			<section class="card p-4 sm:p-5">
				<h2 class="text-lg font-bold text-gray-900">{L('Uitschieters', 'Highlights')}</h2>
				<p class="mb-2 text-sm text-gray-600">{L('Alles wat gelogd is bij elkaar.', 'Everything logged, taken together.')}</p>
				<dl class="divide-y divide-gray-200">
					{#each bests as best}
						<div class="flex items-baseline justify-between gap-3 py-2.5">
							<dt class="text-gray-700">{best.label}</dt>
							<dd class="text-right"><strong class="text-gray-900">{best.value}</strong><span class="block text-sm text-gray-600">{best.when}</span></dd>
						</div>
					{/each}
				</dl>
			</section>
		{/if}
	</div>
{/if}
