<script lang="ts">
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import AddLogin from '$lib/components/AddLogin.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { L } from '$lib/stores/locale.svelte';

	let { data }: { data: PageData } = $props();

	const active = $derived(data.seasons.find((s) => s.is_active));
	// svelte-ignore state_referenced_locally
	let newYear = $state((data.seasons[0]?.year ?? new Date().getFullYear() - 1) + 1);
	let loading = $state(false);
	let error = $state('');

	/** Seasons get the name "Season 2027"; show that in the chosen language */
	const seasonName = (season: { name: string; year: number }) =>
		season.name === `Season ${season.year}` ? L(`Seizoen ${season.year}`, season.name) : season.name;

	async function send(path: string, method: 'POST' | 'PUT', payload: unknown) {
		return fetch(`${base}/api/${path}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		}).catch(() => null);
	}

	const noConnection = () => L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That failed. Check your internet and try again.');

	async function createSeason(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		if (!Number.isInteger(newYear) || newYear < 2020 || newYear > 2100) {
			error = L('Vul een jaar in tussen 2020 en 2100.', 'Enter a year between 2020 and 2100.');
			return;
		}
		if (data.seasons.some((s) => s.year === newYear)) {
			error = L(`Seizoen ${newYear} bestaat al.`, `Season ${newYear} already exists.`);
			return;
		}
		loading = true;
		const res = await send('seasons', 'POST', { year: newYear, name: `Season ${newYear}` });
		if (res?.ok) {
			await invalidateAll();
			newYear = data.seasons[0].year + 1;
		} else error = noConnection();
		loading = false;
	}

	async function activate(season: { id: number; year: number }) {
		if (!confirm(L(`Seizoen ${season.year} starten? Iedereen logt vanaf nu in ${season.year}. Het vorige seizoen blijft te bekijken.`, `Start season ${season.year}? From now on everyone logs in ${season.year}. The previous season can still be viewed.`))) return;
		loading = true;
		error = '';
		const res = await send('seasons', 'PUT', { id: season.id });
		if (res?.ok) await invalidateAll();
		else error = noConnection();
		loading = false;
	}

	// PINs of the tracker and the admin
	let pins = $state({ tracker: '', admin: '' });
	let pinMessage = $state<{ type: 'tracker' | 'admin'; ok: boolean; text: string } | null>(null);

	async function changePin(event: SubmitEvent, type: 'tracker' | 'admin') {
		event.preventDefault();
		loading = true;
		pinMessage = null;
		const res = await send('pins', 'PUT', { type, newPin: pins[type] });
		if (!res?.ok) {
			pinMessage = {
				type,
				ok: false,
				text: res?.status === 400 ? L('Deze PIN is al in gebruik of te kort. Kies een andere.', 'This PIN is already in use or too short. Choose another one.') : noConnection()
			};
		} else if (type === 'tracker') {
			pinMessage = { type, ok: true, text: L('De PIN van de tracker is gewijzigd.', 'The tracker PIN has been changed.') };
			await invalidateAll(); // a tracker login on this device has ended
		} else {
			pinMessage = { type, ok: true, text: L('Je PIN is gewijzigd.', 'Your PIN has been changed.') };
		}
		if (res?.ok) pins[type] = '';
		loading = false;
	}

	const pinForms = $derived([
		{
			type: 'tracker' as const,
			label: L('Nieuwe PIN voor de tracker', 'New tracker PIN'),
			help: L('Voor als iemand anders de logs gaat bijhouden. Wie nu als tracker is ingelogd, moet daarna opnieuw inloggen.', 'For when someone else takes over the tracking. Anyone logged in as tracker has to log in again afterwards.')
		},
		{
			type: 'admin' as const,
			label: L('Nieuwe PIN voor de beheerder', 'New admin PIN'),
			help: L('Dit is je eigen PIN. Op andere toestellen moet je daarna opnieuw inloggen.', 'This is your own PIN. On other devices you have to log in again afterwards.')
		}
	]);
</script>

<PageHeader
	title={L('Seizoenen', 'Seasons')}
	subtitle={L('Elk jaar een nieuw seizoen. Nieuwe logs gaan naar het actieve seizoen.', 'A new season every year. New entries go to the active season.')}
	seasonMenu={false}
/>

<div class="space-y-6">
	<section class="card p-4 sm:p-5">
		<h2 class="text-lg font-bold">{L('Alle seizoenen', 'All seasons')}</h2>
		{#if !active}
			<p class="mt-2 rounded-lg bg-danger-50 text-danger-800 px-3 py-2.5 text-sm">
				{data.seasons.length > 0
					? L('Er is geen actief seizoen, dus niemand kan loggen. Start er hieronder een.', 'There is no active season, so nobody can log. Start one below.')
					: L('Er is nog geen seizoen. Maak hieronder het eerste aan.', 'There is no season yet. Create the first one below.')}
			</p>
		{/if}
		<ul class="divide-y">
			{#each data.seasons as season (season.id)}
				<li class="py-3 flex items-center gap-3 min-h-16">
					<div class="flex-1 min-w-0">
						<h3 class="score text-xl">{season.year}</h3>
						{#if seasonName(season) !== L(`Seizoen ${season.year}`, `Season ${season.year}`)}<p class="text-sm text-gray-600">{season.name}</p>{/if}
					</div>
					{#if season.is_active}
						<span class="rounded-lg bg-brand-50 text-brand-700 font-semibold px-3 py-1.5">{L('Actief', 'Active')}</span>
					{:else}
						<button type="button" onclick={() => activate(season)} disabled={loading} class="btn btn-quiet" aria-label={L(`Seizoen ${season.year} actief maken`, `Make season ${season.year} active`)}>
							{L('Maak actief', 'Make active')}
						</button>
					{/if}
				</li>
			{/each}
		</ul>

		<form onsubmit={createSeason} novalidate class="border-t pt-4">
			<div class="flex items-end gap-2">
				<label class="text-sm font-medium">
					{L('Nieuw seizoen', 'New season')}
					<input type="number" inputmode="numeric" bind:value={newYear} min="2020" max="2100" class="field mt-1 !w-28" />
				</label>
				<button type="submit" disabled={loading} class="btn btn-solid">{L('Aanmaken', 'Create')}</button>
			</div>
			<p class="mt-2 text-sm text-gray-600">{L('Een nieuw seizoen begint pas als je het actief maakt.', 'A new season only starts once you make it active.')}</p>
			{#if error}<p role="alert" class="mt-2 text-sm text-danger-600">{error}</p>{/if}
		</form>
	</section>

	<section class="card p-4 sm:p-5">
		<h2 class="text-lg font-bold">{L('PIN’s', 'PINs')}</h2>
		<p class="mt-1 text-sm text-gray-700">{L('Minstens 4 tekens. De PIN’s van deelnemers maakt de tracker bij Instellingen.', 'At least 4 characters. The tracker creates the players’ PINs in Settings.')}</p>
		<div class="divide-y">
			{#each pinForms as form (form.type)}
				<form onsubmit={(e) => changePin(e, form.type)} class="py-4 last:pb-0">
					<label for="pin-{form.type}" class="font-semibold">{form.label}</label>
					<p class="text-sm text-gray-600">{form.help}</p>
					<div class="mt-2 flex gap-2 max-w-md">
						<input id="pin-{form.type}" type="password" autocomplete="new-password" bind:value={pins[form.type]} minlength="4" class="field min-w-0" />
						<button type="submit" disabled={loading || pins[form.type].length < 4} class="btn btn-solid">{L('Wijzigen', 'Change')}</button>
					</div>
					{#if pinMessage?.type === form.type}
						<p role={pinMessage.ok ? 'status' : 'alert'} class="mt-2 text-sm {pinMessage.ok ? 'text-brand-700' : 'text-danger-600'}">{pinMessage.text}</p>
					{/if}
				</form>
			{/each}
		</div>
	</section>

	<AddLogin />

	<p class="text-sm text-gray-600">
		<a href="{base}/admin/telemetry" class="underline underline-offset-2 inline-flex items-center min-h-11">{L('Technische metingen van het startscherm', 'Technical measurements of the home screen')}</a>
	</p>
</div>
