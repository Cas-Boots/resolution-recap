<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import { invalidateAll } from '$app/navigation';
	import { getDateLocale, L } from '$lib/stores/locale.svelte';
	import X from '@lucide/svelte/icons/x';
	import type { PageData } from './$types';
	import { send } from './api';

	let { data }: { data: PageData } = $props();

	let openPerson = $state<number | null>(null);
	let search = $state('');
	let busy = $state(false);
	let error = $state('');

	const names = $derived(new Intl.DisplayNames(getDateLocale(), { type: 'region' }));
	const nameOf = (code: string, fallback: string) => {
		const name = names.of(code);
		return name && name !== code ? name : fallback;
	};

	const people = $derived(data.people.filter((p) => p.is_active));
	const flags = $derived(new Map(data.availableCountries.map((c) => [c.code, c.flag])));

	function visitedBy(personId: number) {
		return data.countriesVisited
			.filter((v) => v.person_id === personId)
			.map((v) => ({ code: v.country_code, english: v.country_name, name: nameOf(v.country_code, v.country_name), flag: flags.get(v.country_code) ?? '🏳️' }))
			.sort((a, b) => a.name.localeCompare(b.name));
	}

	const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

	function results(personId: number) {
		const query = plain(search.trim());
		if (!query) return [];
		const visited = new Set(visitedBy(personId).map((v) => v.code));
		return data.availableCountries
			.map((c) => ({ code: c.code, english: c.name, flag: c.flag, name: nameOf(c.code, c.name) }))
			.filter((c) => !visited.has(c.code) && (plain(c.name).includes(query) || plain(c.english).includes(query) || c.code.toLowerCase() === query))
			.sort((a, b) => Number(plain(b.name).startsWith(query)) - Number(plain(a.name).startsWith(query)) || a.name.localeCompare(b.name))
			.slice(0, 8);
	}

	async function change(method: 'POST' | 'DELETE', personId: number, country: { code: string; english: string }) {
		busy = true;
		error = '';
		const { ok } =
			method === 'POST'
				? await send('countries', 'POST', { personId, countryCode: country.code, countryName: country.english })
				: await send(`countries?personId=${personId}&countryCode=${country.code}`, 'DELETE');
		if (ok) {
			if (method === 'POST') search = '';
			await invalidateAll();
		} else error = L('De landen zijn niet opgeslagen. Controleer je internet en probeer het opnieuw.', 'The countries were not saved. Check your internet and try again.');
		busy = false;
	}
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L(`Bezochte landen in ${data.season?.year}`, `Countries visited in ${data.season?.year}`)}</h2>
	<p class="mt-1 text-sm text-gray-700">{L('Nederland telt ook mee. Op oudjaarsavond wint de grootste reiziger een prijs.', 'The Netherlands counts too. The biggest traveller wins a prize on New Year’s Eve.')}</p>

	<ul class="mt-2 divide-y">
		{#each people as person (person.id)}
			{@const visited = visitedBy(person.id)}
			{@const open = openPerson === person.id}
			<li class="py-3">
				<div class="flex items-center gap-3">
					<span class="text-2xl"><Avatar name={person.name} emoji={person.emoji} /></span>
					<div class="flex-1 min-w-0">
						<h3 class="font-bold truncate">{person.name}</h3>
						<p class="text-sm text-gray-600">
							{visited.length === 0 ? L('Nog geen landen', 'No countries yet') : visited.length === 1 ? L('1 land', '1 country') : L(`${visited.length} landen`, `${visited.length} countries`)}
						</p>
						{#if !open && visited.length > 0}<p class="text-xl leading-relaxed" aria-label={visited.map((v) => v.name).join(', ')} role="img">{visited.map((v) => v.flag).join(' ')}</p>{/if}
					</div>
					<button
						type="button"
						onclick={() => { openPerson = open ? null : person.id; search = ''; error = ''; }}
						aria-expanded={open}
						aria-label={L(`Landen van ${person.name} bewerken`, `Edit ${person.name}'s countries`)}
						class="btn btn-quiet"
					>
						{open ? L('Klaar', 'Done') : L('Bewerken', 'Edit')}
					</button>
				</div>

				{#if open}
					<div class="mt-3 space-y-3">
						{#if visited.length > 0}
							<ul class="flex flex-wrap gap-2">
								{#each visited as country (country.code)}
									<li>
										<button type="button" disabled={busy} onclick={() => change('DELETE', person.id, country)} aria-label={L(`${country.name} weghalen`, `Remove ${country.name}`)} class="chip">
											{country.flag} {country.name} <X size={16} aria-hidden="true" />
										</button>
									</li>
								{/each}
							</ul>
						{/if}
						<label class="block text-sm font-medium">
							{L('Land toevoegen', 'Add a country')}
							<input type="search" bind:value={search} autocomplete="off" placeholder={L('Typ een land, bijvoorbeeld Spanje', 'Type a country, for example Spain')} class="field mt-1" />
						</label>
						{#if search.trim()}
							{@const found = results(person.id)}
							{#if found.length > 0}
								<ul class="flex flex-wrap gap-2">
									{#each found as country (country.code)}
										<li><button type="button" disabled={busy} onclick={() => change('POST', person.id, country)} class="btn btn-quiet">{country.flag} {country.name}</button></li>
									{/each}
								</ul>
							{:else}
								<p class="text-sm text-gray-600">{L('Geen nieuw land gevonden met deze naam.', 'No new country found with this name.')}</p>
							{/if}
						{/if}
						{#if error}<p role="alert" class="text-sm text-danger-600">{error}</p>{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</section>
