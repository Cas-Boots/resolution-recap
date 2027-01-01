<script lang="ts">
	import { daysInYear } from '#lib/seasonRules.ts';
	import type { YearForecast } from '#lib/server/yearForecast.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';

	interface Props {
		forecast: YearForecast;
		/** Whose year it is, for a manager; left out on your own page */
		name?: string;
	}
	let { forecast: own, name }: Props = $props();

	const HEIGHT = 210;
	const TOP = 20;
	const BOTTOM = 24;
	const LEFT = 30;
	const RIGHT = 8;

	let width = $state(340);
	/** Day that is pointed at */
	let pointed = $state<number | null>(null);

	const count = $derived(own.days.length);
	const end = $derived(own.course[own.course.length - 1]);
	const days = $derived(daysInYear(own.year));
	const step = $derived([10, 20, 25, 50, 100, 200, 250].find((s) => Math.max(own.goal, end.high) / s <= 4.5) ?? 500);
	const top = $derived(Math.max(own.goal, end.high) * 1.06);
	const ticks = $derived(Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step));
	const x = $derived((day: number) => LEFT + (day / days) * (width - LEFT - RIGHT));
	const y = $derived((n: number) => TOP + (1 - n / top) * (HEIGHT - TOP - BOTTOM));
	const quarters = $derived([0, 3, 6, 9].map((m) => {
		const first = new Date(own.year, m, 1);
		return { day: Math.round((first.getTime() - new Date(own.year, 0, 1).getTime()) / 86_400_000), name: first.toLocaleDateString(getDateLocale(), { month: 'short' }) };
	}));

	const upTo = (day: number) => own.days.filter((d) => d <= day).length;
	const line = $derived(`M${x(0)},${y(0)}` + own.days.map((d, i) => `H${x(d)}V${y(i + 1)}`).join('') + `H${x(own.today)}`);
	const path = (points: [number, number][]) => points.map(([day, n], i) => `${i ? 'L' : 'M'}${x(day)},${y(n)}`).join('');
	const fan = $derived(path([...own.course.map((c): [number, number] => [c.day, c.high]), ...[...own.course].reverse().map((c): [number, number] => [c.day, c.low])]) + 'Z');
	const middle = $derived(path(own.course.map((c) => [c.day, c.expected])));

	const pointedAt = $derived.by(() => {
		if (pointed === null) return null;
		const date = (day: number) => new Date(own.year, 0, day).toLocaleDateString(getDateLocale(), { day: 'numeric', month: 'long' });
		if (pointed <= own.today) return { day: pointed, n: upTo(pointed), text: L(`${date(pointed)}: ${upTo(pointed)} keer`, `${date(pointed)}: ${upTo(pointed)} times`) };
		const near = own.course.reduce((a, b) => (Math.abs(b.day - pointed!) < Math.abs(a.day - pointed!) ? b : a));
		return { day: near.day, n: near.expected, text: L(`${date(near.day)}: ongeveer ${near.expected}, tussen ${near.low} en ${near.high}`, `${date(near.day)}: about ${near.expected}, between ${near.low} and ${near.high}`) };
	});
	function point(event: PointerEvent) {
		const box = (event.currentTarget as Element).getBoundingClientRect();
		pointed = Math.min(days, Math.max(1, Math.round(((event.clientX - box.left - LEFT) / (width - LEFT - RIGHT)) * days)));
	}

	const percent = (chance: number) => Math.min(99, Math.round(chance * 100));
	/** Only good news: a week without sport is no reason to rub it in */
	const gained = $derived.by(() => {
		if (own.chanceBefore === null || count >= own.goal) return '';
		const [before, now] = [percent(own.chanceBefore), percent(own.chance)];
		return now > before && now >= 20 ? L(`Goede week: je kans op je doel ging van ${before}% naar ${now}%.`, `Good week: the chance to reach your goal went from ${before}% to ${now}%.`) : '';
	});
	/** Far behind: then show the way to the goal instead of where it goes wrong */
	const behind = $derived(count < own.goal && own.chance < 0.2);
	const road = $derived((((own.goal - count) / (days - own.today + 1)) * 7).toLocaleString(getDateLocale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }));
	/** What a manager reads; about yourself it is in the text above the standings */
	const chance = $derived.by(() => {
		if (count >= own.goal) return L('Het doel is gehaald.', 'The goal is reached.');
		const now = own.chance < 0.01 ? L('minder dan 1', 'less than 1') : percent(own.chance);
		return L(`De kans op het doel van ${own.goal} is ${now}%`, `The chance to reach the goal of ${own.goal} is ${now}%`) + (behind ? L(`: daarvoor is ${road} keer per week nodig, de schuine lijn.`, `: that takes ${road} times a week, the sloping line.`) : '.');
	});
	const range = $derived(
		behind && !name
			? L(`De schuine lijn is jouw weg naar ${own.goal}: vanaf nu ${road} keer per week.`, `The sloping line is your way to ${own.goal}: ${road} times a week from now on.`)
			: end.low === end.high
			? L(`${name ?? 'Je'} komt uit op ${end.low} keer.`, `${name ?? 'You'} will end up at ${end.low}.`)
			: L(`${name ?? 'Je'} komt waarschijnlijk uit tussen ${end.low} en ${end.high} keer.`, `${name ?? 'You'} will probably end up between ${end.low} and ${end.high} times.`)
	);
</script>

<section class="card p-4" aria-labelledby="own-year">
	<h2 id="own-year" class="text-xl font-extrabold">{name ? L('Waar gaat het heen?', 'Where is it heading?') : L('Jouw jaar', 'Your year')}</h2>
	<p class="mt-1 text-gray-700">{range} {name ? chance : gained}</p>

	<div class="mt-3" bind:clientWidth={width}>
		<svg
			{width}
			height={HEIGHT}
			role="img"
			aria-label={L(`Grafiek: nu ${count} keer, doel ${own.goal}. ${range}`, `Chart: ${count} times now, goal ${own.goal}. ${range}`)}
			onpointermove={point}
			onpointerdown={point}
			onpointerleave={() => (pointed = null)}
		>
			{#each ticks as n}
				<line x1={LEFT} x2={width - RIGHT} y1={y(n)} y2={y(n)} class="grid-line" />
				<text x={LEFT - 6} y={y(n)} dy="0.35em" text-anchor="end">{n}</text>
			{/each}
			{#each quarters as q}<text x={x(q.day)} y={HEIGHT - 6}>{q.name}</text>{/each}
			<path d={fan} class="fan" />
			<path d={middle} class="middle" />
			<line x1={LEFT} x2={width - RIGHT} y1={y(own.goal)} y2={y(own.goal)} class="goal" />
			<text x={LEFT + 4} y={y(own.goal) - 6} class="strong">{L('Doel', 'Goal')} {own.goal}</text>
			{#if behind}<line x1={x(own.today)} y1={y(count)} x2={x(days)} y2={y(own.goal)} class="goal" />{/if}
			<path d={line} class="line" />
			{#if pointedAt}
				<line x1={x(pointedAt.day)} x2={x(pointedAt.day)} y1={TOP} y2={HEIGHT - BOTTOM} class="cross" />
				<circle cx={x(pointedAt.day)} cy={y(pointedAt.n)} r="5" />
			{:else}
				<circle cx={x(own.today)} cy={y(count)} r="5" />
			{/if}
		</svg>
	</div>
	<p class="mt-1 min-h-10 text-sm text-gray-600">
		{pointedAt?.text ?? (name ? L('In vier van de vijf gevallen blijft het binnen het lichte vlak. Dat begint bij het ritme van vorig jaar en leert van elke keer sporten.', 'Four times out of five it stays within the light area. That starts from the pace of last year and learns from every workout.') : L('Ga je door zoals nu, dan blijf je in vier van de vijf gevallen binnen het lichte vlak. Het begint bij je ritme van vorig jaar en leert van elke keer dat je sport.', 'If you go on like this, you stay within the light area four times out of five. It starts from your pace of last year and learns from every workout.'))}
	</p>
</section>

<style>
	svg {
		display: block;
		touch-action: pan-y;
	}
	text {
		fill: var(--color-gray-600);
		font-size: 0.75rem;
	}
	.strong {
		fill: var(--color-gray-900);
		font-weight: 700;
		paint-order: stroke;
		stroke: var(--color-surface);
		stroke-width: 3px;
	}
	.grid-line {
		stroke: var(--color-gray-200);
	}
	.goal {
		stroke: var(--color-gray-900);
		stroke-width: 1.5;
	}
	.fan {
		fill: var(--color-brand-100);
	}
	.middle {
		fill: none;
		stroke: var(--color-brand-400);
		stroke-width: 2;
		stroke-dasharray: 2 5;
		stroke-linecap: round;
	}
	.line {
		fill: none;
		stroke: var(--color-brand-600);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.cross {
		stroke: var(--color-gray-400);
	}
	circle {
		fill: var(--color-brand-600);
		stroke: var(--color-surface);
		stroke-width: 2;
	}
</style>
