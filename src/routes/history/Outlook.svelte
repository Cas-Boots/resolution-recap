<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PersonalRecord, Prediction, YearOverYearComparison } from '$lib/server/db';
	import { FORECAST_FROM } from '$lib/forecast';
	import { L } from '$lib/stores/locale.svelte';
	import { daysInYear } from '$lib/seasonRules';
	import { num, unit } from '$lib/components/person/text';

	interface Props {
		year: number;
		dayOfYear: number;
		finished: boolean;
		predictions: Prediction[];
		yearOverYear: YearOverYearComparison[];
		records: PersonalRecord[];
		onshowseasons: () => void;
	}

	let { year, dayOfYear, finished, predictions, yearOverYear, records, onshowseasons }: Props = $props();

	// Two workouts in the first week would forecast a hundred: wait until the pace means something
	const early = $derived(!finished && dayOfYear < FORECAST_FROM);
	const previousYear = $derived(yearOverYear[0]?.previous_year);
	const rows = $derived(
		predictions.map((p) => {
			const previous = yearOverYear.find((y) => y.person_name === p.person_name);
			const record = records.find((r) => r.person_name === p.person_name);
			return {
				name: p.person_name,
				emoji: p.person_emoji,
				current: p.current_score,
				final: finished || early ? p.current_score : p.projected_final,
				perWeek: (p.current_score / p.days_elapsed) * 7,
				difference: early ? null : (previous?.difference ?? null),
				record,
				beats: record && !early ? (finished ? p.current_score : p.projected_final) > record.record_score : false
			};
		})
	);

	// Bars share one scale, so the lines for last year can be compared between people
	const max = $derived(Math.max(1, ...rows.flatMap((r) => [r.final, r.record?.record_score ?? 0])));

	function compare(difference: number): string {
		const n = num(Math.abs(difference));
		if (difference === 0) {
			return finished ? L(`Evenveel als in ${previousYear}`, `Same as in ${previousYear}`) : L(`Gelijk met het tempo van ${previousYear}`, `Level with the pace of ${previousYear}`);
		}
		if (finished) {
			return difference > 0 ? L(`${n} meer dan in ${previousYear}`, `${n} more than in ${previousYear}`) : L(`${n} minder dan in ${previousYear}`, `${n} fewer than in ${previousYear}`);
		}
		return difference > 0 ? L(`${n} voor op het tempo van ${previousYear}`, `${n} ahead of the pace of ${previousYear}`) : L(`${n} achter op het tempo van ${previousYear}`, `${n} behind the pace of ${previousYear}`);
	}
</script>

{#if rows.length === 0}
	<section class="card p-6 text-center">
		<h2 class="text-lg font-bold text-gray-900">{L(`Nog niets gelogd in ${year}`, `Nothing logged in ${year} yet`)}</h2>
		<p class="mx-auto mt-1 max-w-prose text-gray-700">
			{L('Na de eerste keer sporten zie je hier waar iedereen op oudejaarsavond uitkomt.', "After the first workout you'll see here where everyone will end up on New Year's Eve.")}
		</p>
		<button type="button" class="btn btn-solid mt-4" onclick={onshowseasons}>{L('Bekijk de vorige seizoenen', 'See earlier seasons')}</button>
	</section>
{:else}
	<section class="card">
		<div class="p-4 sm:px-5">
			<h2 class="text-lg font-bold text-gray-900">
				{finished ? L(`Hoe deed iedereen het in ${year}?`, `How did everyone do in ${year}?`) : L('Waar komt iedereen uit?', 'Where will everyone end up?')}
			</h2>
			<p class="text-sm text-gray-700">
				{#if finished}
					{L('Aantal keer gesport, vergeleken met het jaar ervoor.', 'Number of workouts, compared with the year before.')}
				{:else if early}
					{L('Vanaf 14 januari zie je hier een prognose. Tot die tijd: de stand naast ieders record.', 'From 14 January this shows a forecast. Until then: the score next to everyone\'s record.')}
				{:else}
					{L(`Dag ${dayOfYear} van ${daysInYear(year)}. De prognose gaat uit van het tempo tot nu toe en dat van vorig jaar.`, `Day ${dayOfYear} of ${daysInYear(year)}. The forecast is based on the pace so far and that of last year.`)}
					{#if dayOfYear < 90}{L('Zo vroeg in het jaar kan die nog flink veranderen.', 'This early in the year it can still change a lot.')}{/if}
				{/if}
			</p>
		</div>
		<ol class="divide-y divide-gray-200 border-t border-gray-200">
			{#each rows as row (row.name)}
				<li class="p-4 sm:px-5">
					<div class="flex items-start gap-3">
						<span class="text-2xl"><Avatar name={row.name} emoji={row.emoji} /></span>
						<div class="min-w-0 flex-1">
							<p class="font-bold text-gray-900">{row.name}</p>
							{#if row.difference !== null}
								<p class="text-sm {row.difference < 0 ? 'text-danger-700' : 'text-brand-700'}">{compare(row.difference)}</p>
							{/if}
						</div>
						<p class="text-right">
							<span class="score block text-3xl text-gray-900">{num(row.final)}</span>
							<span class="text-sm text-gray-600">
								{#if finished}{L(`${num(row.perWeek)} per week`, `${num(row.perWeek)} a week`)}{:else if early}{unit('Sporting', row.current)}{:else}{L(`verwacht, nu ${row.current}`, `expected, ${row.current} now`)}{/if}
							</span>
						</p>
					</div>

					<div class="relative mt-3 h-3 rounded-sm bg-gray-100" aria-hidden="true">
						{#if !finished}
							<div class="absolute inset-y-0 left-0 rounded-sm bg-brand-200" style="width: {(row.final / max) * 100}%"></div>
						{/if}
						<div class="absolute inset-y-0 left-0 rounded-sm bg-solid" style="width: {(row.current / max) * 100}%"></div>
						{#if row.record}
							<div class="absolute -inset-y-1 w-1 -ml-0.5 rounded-full bg-gray-900 ring-2 ring-surface" style="left: {(row.record.record_score / max) * 100}%"></div>
						{/if}
					</div>

					{#if row.record}
						<p class="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-700">
							<span>
								{finished && row.beats ? L('Oude record', 'Old record') : L('Record', 'Record')}:
								{num(row.record.record_score)} ({row.record.record_year})
							</span>
							{#if row.beats}
								<span class="rounded bg-gold px-2 py-0.5 font-semibold text-gold-ink">
									{finished ? L('Nieuw record', 'New record') : L('Op weg naar een record', 'Heading for a record')}
								</span>
							{/if}
						</p>
					{/if}
				</li>
			{/each}
		</ol>
		{#if records.length > 0}
			<p class="border-t border-gray-200 p-4 text-sm text-gray-700 sm:px-5">
				<span class="mr-1 inline-block h-4 w-1 rounded-full bg-gray-900 align-middle" aria-hidden="true"></span>
				{L('Het streepje is het eigen record uit een eerder seizoen.', 'The mark is their own record from an earlier season.')}
			</p>
		{/if}
	</section>
{/if}
