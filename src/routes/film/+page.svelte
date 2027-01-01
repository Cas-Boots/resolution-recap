<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { getDateLocale, L } from '$lib/stores/locale.svelte';
	import { perMonth } from '$lib/yearStory';
	import type { PageData } from './$types';
	import Film from './Film.svelte';

	let { data }: { data: PageData } = $props();

	const film = $derived(data.film);
	const ready = $derived(!!film?.logs.some((l) => !l.cake));
	let open = $state(false);
	let index = $state(0);

	const table = $derived(film?.people.map((p, i) => ({ ...p, months: perMonth(film.logs, i) })) ?? []);
	const monthName = (m: number) => new Intl.DateTimeFormat(getDateLocale(), { month: 'short' }).format(new Date(2027, m, 1)).replace('.', '');
	const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

	function start(from: number) {
		index = from;
		open = true;
	}
</script>

<PageHeader
	title={film ? L(`De film van ${film.year}`, `The film of ${film.year}`) : L('Jaarfilm', 'Year film')}
	subtitle={L('Ons jaar in beeld, het mooist op een groot scherm.', 'Our year in pictures, best on a big screen.')}
/>

{#if !film || !ready}
	<div class="card p-5">
		<h2 class="text-lg font-bold">{L('Er is nog geen film', 'There is no film yet')}</h2>
		<p class="mt-1 text-gray-700">
			{#if page.data.role === 'participant'}{L('Hij verschijnt hier op 1 januari, na oud en nieuw.', 'It appears here on 1 January, after New Year’s Eve.')}
			{:else}{L('Zodra iemand sport, maakt de app hem vanzelf. Een ander jaar kies je met de knop rechtsboven.', 'As soon as somebody works out, the app makes it by itself. Choose another year with the button at the top.')}{/if}
		</p>
		{#if page.data.role === 'participant'}<a href="{base}/album" class="btn btn-solid mt-3">{L('Naar het album', 'To the album')}</a>{/if}
	</div>
{:else}
	<div class="space-y-5">
		<div class="card p-5">
			<p class="text-gray-700">
				{film.running ? L('Het jaar loopt nog, dus dit is de film tot nu toe. De groep krijgt hem pas op 1 januari.', 'The year is still running, so this is the film so far. The group only gets it on 1 January.') : L('Een race door het jaar, onze sporten en doelen, en van iedereen een portret.', 'A race through the year, our sports and goals, and a portrait of everybody.')}
			</p>
			<div class="mt-4 flex flex-wrap gap-2">
				<button type="button" onclick={() => start(0)} class="btn btn-solid flex-1 sm:flex-none">{L('Start de film', 'Start the film')}</button>
				{#if index > 0}<button type="button" onclick={() => start(index)} class="btn btn-quiet flex-1 sm:flex-none">{L('Verder waar je was', 'Continue where you were')}</button>{/if}
			</div>
			<p class="mt-3 text-sm text-gray-600">{L('Tik of druk op spatie voor de volgende scène, F voor volledig scherm.', 'Tap or press space for the next scene, F for full screen.')}</p>
		</div>

		<details class="card px-5 py-2">
			<summary class="min-h-11 py-2.5 font-bold">{L('Alle cijfers', 'All numbers')}</summary>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="overflow-x-auto pb-3" tabindex="0" role="region" aria-label={L('Alle cijfers', 'All numbers')}>
				<table class="w-full text-right text-sm">
					<caption class="sr-only">{L('Hoe vaak iedereen sportte, per maand', 'How often everybody worked out, per month')}</caption>
					<thead><tr><th scope="col" class="py-1 pr-3 text-left">{L('Naam', 'Name')}</th>{#each { length: 12 } as _, m}<th scope="col" class="px-1.5">{monthName(m)}</th>{/each}<th scope="col" class="pl-3">{L('Totaal', 'Total')}</th></tr></thead>
					<tbody>
						{#each table as row}
							<tr class="border-t"><th scope="row" class="py-2 pr-3 text-left">{row.name}</th>{#each row.months as count}<td class="px-1.5">{count}</td>{/each}<td class="pl-3 font-bold">{sum(row.months)}</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</details>
	</div>
{/if}

{#if open && film}
	<Film {film} bind:index onclose={() => (open = false)} />
{/if}
