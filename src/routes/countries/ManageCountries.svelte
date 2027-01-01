<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { Person } from '$lib/server/db';
	import { base } from '$app/paths';
	import { invalidateAll } from '$app/navigation';
	import X from '@lucide/svelte/icons/x';
	import { L } from '$lib/stores/locale.svelte';
	import type { Country, Visited } from './types';

	interface Props {
		people: Person[];
		countries: Country[];
		visited: Visited[];
	}

	let { people, countries, visited }: Props = $props();

	let personId = $state<number | null>(null);
	let search = $state('');
	let pending = $state<string | null>(null);
	let error = $state('');

	const person = $derived(people.find((p) => p.id === personId));
	const has = (id: number, code: string) => visited.some((v) => v.country.code === code && v.visitors.some((p) => p.id === id));
	const countFor = (id: number) => visited.filter((v) => v.visitors.some((p) => p.id === id)).length;
	const own = $derived(person ? countries.filter((c) => has(person.id, c.code)) : []);

	// "curacao" finds Curaçao
	const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const found = $derived.by(() => {
		const query = plain(search.trim());
		if (!query) return countries;
		return countries.filter((c) => plain(c.label).includes(query) || plain(c.name).includes(query) || c.code.toLowerCase() === query);
	});

	async function toggle(country: Country) {
		if (!person || pending) return;
		const remove = has(person.id, country.code);
		pending = country.code;
		error = '';
		try {
			const res = remove
				? await fetch(`${base}/api/countries?personId=${person.id}&countryCode=${country.code}`, { method: 'DELETE' })
				: await fetch(`${base}/api/countries`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ personId: person.id, countryCode: country.code, countryName: country.name })
					});
			if (!res.ok) throw new Error();
			await invalidateAll();
		} catch {
			error = remove
				? L(`${country.label} weghalen is niet gelukt. Controleer je verbinding en probeer het opnieuw.`, `Could not remove ${country.label}. Check your connection and try again.`)
				: L(`${country.label} toevoegen is niet gelukt. Controleer je verbinding en probeer het opnieuw.`, `Could not add ${country.label}. Check your connection and try again.`);
		} finally {
			pending = null;
		}
	}
</script>

<section id="toevoegen" class="card scroll-mt-4 p-4 sm:p-5">
	<h2 class="text-lg font-bold text-gray-900">{L('Landen bijwerken', 'Update countries')}</h2>
	<p class="text-sm text-gray-700">{L('Kies eerst wie er op reis was. Nederland telt ook mee.', 'First pick who travelled. The Netherlands counts too.')}</p>

	<div class="mt-3 flex flex-wrap gap-2">
		{#each people as p (p.id)}
			<button
				type="button"
				class="chip"
				aria-pressed={p.id === personId}
				onclick={() => {
					personId = p.id === personId ? null : p.id;
					error = '';
				}}
			>
				<Avatar name={p.name} emoji={p.emoji} /> {p.name} <strong>{countFor(p.id)}</strong>
			</button>
		{/each}
	</div>

	{#if person}
		<div class="mt-5 border-t border-gray-200 pt-4">
			<h3 class="font-bold text-gray-900">{L(`Waar ${person.name} al was`, `Where ${person.name} has been`)}</h3>
			{#if own.length > 0}
				<ul class="mt-2 flex flex-wrap gap-2">
					{#each own as country (country.code)}
						<li>
							<button
								type="button"
								class="btn btn-quiet px-3 font-medium"
								disabled={pending === country.code}
								aria-label={L(`${country.label} weghalen bij ${person.name}`, `Remove ${country.label} from ${person.name}`)}
								onclick={() => toggle(country)}
							>
								{country.flag} {country.label}
								<X size={16} aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-1 text-gray-700">{L('Nog nergens. Vink hieronder het eerste land aan.', 'Nowhere yet. Tick the first country below.')}</p>
			{/if}

			{#if error}<p role="alert" class="mt-3 rounded-lg bg-danger-50 p-3 text-danger-800">{error}</p>{/if}

			<label for="country-search" class="mb-1 mt-5 block font-bold text-gray-900">{L('Land zoeken', 'Find a country')}</label>
			<input id="country-search" type="search" bind:value={search} autocomplete="off" placeholder={L('Bijvoorbeeld Spanje', 'For example Spain')} class="field" />

			{#if found.length === 0}
				<p class="mt-3 text-gray-700">{L(`Geen land gevonden met "${search}". Probeer een deel van de naam.`, `No country matches "${search}". Try part of the name.`)}</p>
			{:else}
				<ul class="mt-2 grid max-h-96 overflow-y-auto rounded-lg border border-gray-200 sm:grid-cols-2">
					{#each found as country (country.code)}
						<li>
							<label class="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-gray-50">
								<input
									type="checkbox"
									class="size-5 shrink-0 accent-solid"
									checked={has(person.id, country.code)}
									disabled={pending !== null}
									onchange={(e) => {
										const box = e.currentTarget;
										void toggle(country).then(() => (box.checked = has(person.id, country.code)));
									}}
								/>
								<span aria-hidden="true">{country.flag}</span>
								<span class="min-w-0 text-gray-900">{country.label}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</section>
