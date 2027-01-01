<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import Plus from '@lucide/svelte/icons/plus';
	import { getDateLocale, getT, L } from '$lib/stores/locale.svelte';
	import { getMedal, getRank } from '$lib/ranking';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import CountryMap from './CountryMap.svelte';
	import ManageCountries from './ManageCountries.svelte';
	import type { Country, Visited } from './types';

	let { data }: { data: PageData } = $props();

	const countries = $derived.by((): Country[] => {
		const names = new Intl.DisplayNames([getDateLocale()], { type: 'region' });
		const collator = new Intl.Collator(getDateLocale());
		return (data.countries ?? [])
			.map((c) => {
				const label = names.of(c.code);
				return { ...c, label: label && label !== c.code ? label : c.name };
			})
			.sort((a, b) => collator.compare(a.label, b.label));
	});

	const visited = $derived.by((): Visited[] => {
		const byCode = new Map<string, Visited>();
		for (const visit of data.visits ?? []) {
			let entry = byCode.get(visit.country_code);
			if (!entry) {
				const country = countries.find((c) => c.code === visit.country_code) ?? {
					code: visit.country_code,
					name: visit.country_name,
					label: visit.country_name,
					flag: '🏳️',
					lat: NaN,
					lng: NaN
				};
				entry = { country, visitors: [] };
				byCode.set(visit.country_code, entry);
			}
			entry.visitors.push({ id: visit.person_id, name: visit.person_name, emoji: visit.person_emoji });
		}
		return [...byCode.values()].sort((a, b) => b.visitors.length - a.visitors.length || a.country.label.localeCompare(b.country.label));
	});

	const ranking = $derived.by(() => {
		const people = new Map<number, { id: number; name: string; emoji: string; countries: Country[] }>();
		for (const { country, visitors } of visited) {
			for (const visitor of visitors) {
				if (!people.has(visitor.id)) people.set(visitor.id, { ...visitor, countries: [] });
				people.get(visitor.id)!.countries.push(country);
			}
		}
		return [...people.values()]
			.map((p) => ({ ...p, countries: p.countries.sort((a, b) => a.label.localeCompare(b.label)) }))
			.sort((a, b) => b.countries.length - a.countries.length || a.name.localeCompare(b.name));
	});

	const countryWord = (count: number) => (count === 1 ? L('land', 'country') : L('landen', 'countries'));
</script>

<PageHeader
	title={getT().nav.countries}
	subtitle={visited.length === 0 ? L('Wie komt dit jaar in de meeste landen?', 'Who will visit the most countries this year?') : undefined}
>
	{#snippet actions()}
		{#if data.season && visited.length > 0}
			<a href="#toevoegen" class="on-field"><Plus size={18} aria-hidden="true" />{L('Land toevoegen', 'Add a country')}</a>
		{/if}
	{/snippet}
	{#if visited.length > 0}
		<div class="mt-4 flex items-end gap-3">
			<span class="score text-7xl">{visited.length}</span>
			<p class="pb-0.5 leading-snug">
				<span class="block text-lg font-semibold">{visited.length === 1 ? L('land bezocht', 'country visited') : L('landen bezocht', 'countries visited')}</span>
				<span class="text-white/85">{L('door de hele groep', 'by the whole group')}</span>
			</p>
		</div>
	{/if}
</PageHeader>

{#if data.authorized}
	{#if !data.season}
		<p class="card p-6 text-gray-700">{L('Er is nog geen seizoen. Vraag de beheerder om er een te starten.', 'There is no season yet. Ask the admin to start one.')}</p>
	{:else}
		<div class="space-y-5">
			{#if visited.length === 0}
				<ManageCountries people={data.people} {countries} {visited} />
			{/if}

			<section class="card overflow-hidden">
				<h2 class="px-4 py-3 text-lg font-bold text-gray-900 sm:px-5">{visited.length === 0 ? L('De kaart is nog leeg', 'The map is still empty') : L('Op de kaart', 'On the map')}</h2>
				<CountryMap {visited} />
			</section>

			{#if visited.length > 0}
				<section class="card overflow-hidden">
					<h2 class="px-4 py-3 text-lg font-bold text-gray-900 sm:px-5">{L('Wie kwam het verst rond?', 'Who got around the most?')}</h2>
					<ol class="divide-y divide-gray-200 border-t border-gray-200">
						{#each ranking as person, i (person.id)}
							{@const rank = getRank(i, ranking, (p) => p.countries.length)}
							<li class="p-4 sm:px-5 {rank === 1 ? 'bg-gold-50' : ''}">
								<div class="flex items-center gap-3">
									<span class="w-7 shrink-0 text-center text-lg text-gray-600">{getMedal(rank) || rank}</span>
									<span class="min-w-0 flex-1 truncate text-lg font-bold text-gray-900"><Avatar name={person.name} emoji={person.emoji} /> {person.name}</span>
									<span class="text-right"><strong class="score text-2xl text-gray-900">{person.countries.length}</strong> <span class="text-sm text-gray-700">{countryWord(person.countries.length)}</span></span>
								</div>
								<ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800 sm:pl-10">
									{#each person.countries as country (country.code)}<li>{country.flag} {country.label}</li>{/each}
								</ul>
							</li>
						{/each}
					</ol>
				</section>

				<section class="card p-4 sm:p-5">
					<h2 class="mb-2 text-lg font-bold text-gray-900">{L('Per land', 'By country')}</h2>
					<ul class="grid gap-x-8 sm:grid-cols-2">
						{#each visited as { country, visitors } (country.code)}
							<li class="flex items-baseline justify-between gap-4 border-t border-gray-200 py-2.5">
								<span class="font-semibold text-gray-900">{country.flag} {country.label}</span>
								<span class="text-right text-sm text-gray-700">{visitors.length === data.people.length ? L('iedereen', 'everyone') : visitors.map((v) => v.name).join(', ')}</span>
							</li>
						{/each}
					</ul>
				</section>

				<ManageCountries people={data.people} {countries} {visited} />
			{/if}
		</div>
	{/if}
{/if}
