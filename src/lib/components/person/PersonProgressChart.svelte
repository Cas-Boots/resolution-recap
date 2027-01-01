<script lang="ts">
	import { L } from '#lib/stores/locale.svelte.ts';
	import { daysInYear } from '#lib/seasonRules.ts';
	import { day, monthName, num } from './text';

	interface Props {
		/** One date per workout, in any order */
		dates: string[];
		year: number;
		/** Last day to draw, 1-based */
		lastDay: number;
		goal: number | null;
		name: string;
	}

	let { dates, year, lastDay, goal, name }: Props = $props();

	const HEIGHT = 240;
	const TOP = 22;
	const BOTTOM = HEIGHT - 24;
	const LEFT = 32;

	let width = $state(340);
	const right = $derived(width - 40);
	const total = $derived(daysInYear(year));

	/** Running total per day of the season; index 0 is the start */
	const totals = $derived.by(() => {
		const perDay = new Array<number>(total + 1).fill(0);
		for (const date of dates) perDay[Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86400000) + 1]++;
		for (let i = 1; i < perDay.length; i++) perDay[i] += perDay[i - 1];
		return perDay.slice(0, lastDay + 1);
	});

	const final = $derived(totals[totals.length - 1]);
	const max = $derived(Math.max(goal ?? 0, final, 5));
	const step = $derived([1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => max / s <= 5) ?? 1000);
	const ticks = $derived(Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step));

	const x = (dayNumber: number) => LEFT + (dayNumber / total) * (right - LEFT);
	const y = (value: number) => BOTTOM - (value / max) * (BOTTOM - TOP);

	const line = $derived(totals.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' '));
	const months = $derived(Array.from({ length: 12 }, (_, i) => ({ i, x: x((Date.UTC(year, i, 1) - Date.UTC(year, 0, 1)) / 86400000) })));

	let picked = $state<number | null>(null);
	const at = $derived(Math.min(picked ?? lastDay, lastDay));
	const atDate = $derived(new Date(Date.UTC(year, 0, Math.max(at, 1))).toISOString().slice(0, 10));
	const expected = $derived(goal ? (goal * at) / total : null);

	function pick(event: PointerEvent & { currentTarget: SVGSVGElement }) {
		const position = event.clientX - event.currentTarget.getBoundingClientRect().left;
		picked = Math.max(1, Math.min(lastDay, Math.round(((position - LEFT) / (right - LEFT)) * total)));
	}
</script>

<p class="text-gray-700">
	<strong class="text-gray-900">{num(totals[at])}</strong>
	{L('keer gesport tot en met', 'workouts up to and including')}
	{day(atDate, { day: 'numeric', month: 'long' })}{#if expected !== null && at < total}, {L('op schema was', 'on schedule was')} {num(Math.round(expected))}{/if}.
</p>

<div bind:clientWidth={width} class="mt-3">
	<svg
		{width}
		height={HEIGHT}
		class="block touch-pan-y"
		role="img"
		aria-label={L(
			`${name} sportte ${final} keer in ${year}${goal ? `, het doel was ${goal}` : ''}.`,
			`${name} did ${final} workouts in ${year}${goal ? `, the goal was ${goal}` : ''}.`
		)}
		onpointermove={pick}
		onpointerdown={pick}
		onpointerleave={() => (picked = null)}
	>
		{#each ticks as tick}
			<line x1={LEFT} x2={right} y1={y(tick)} y2={y(tick)} class="stroke-gray-200" />
			<text x={LEFT - 6} y={y(tick) + 4} text-anchor="end" class="fill-gray-600 text-xs">{tick}</text>
		{/each}
		{#each months as month}
			{#if width > 560 || month.i % 3 === 0}
				<text x={month.x} y={HEIGHT - 4} class="fill-gray-600 text-xs">{monthName(month.i, 'short')}</text>
			{/if}
		{/each}

		{#if goal}
			<line x1={x(0)} y1={y(0)} x2={x(total)} y2={y(goal)} class="stroke-gray-500" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round" />
			<text x={x(total)} y={Math.abs(y(goal) - y(final)) < 16 && lastDay > total * 0.8 ? y(goal) - 10 : y(goal) + 4} dx={Math.abs(y(goal) - y(final)) < 16 && lastDay > total * 0.8 ? 38 : 6} text-anchor={Math.abs(y(goal) - y(final)) < 16 && lastDay > total * 0.8 ? 'end' : 'start'} class="fill-gray-600 text-xs">{L('doel', 'goal')}</text>
		{/if}
		<polyline points={line} fill="none" class="stroke-brand-500" stroke-width="2" stroke-linejoin="round" />

		<line x1={x(at)} x2={x(at)} y1={TOP} y2={BOTTOM} class="stroke-gray-400" opacity={picked === null ? 0 : 1} />
		<circle cx={x(at)} cy={y(totals[at])} r="5" class="fill-brand-500 stroke-surface" stroke-width="2" />
		{#if picked === null}
			<text x={x(lastDay) + 9} y={y(final) + 5} class="fill-gray-900 text-sm font-bold">{final}</text>
		{/if}
	</svg>
</div>
