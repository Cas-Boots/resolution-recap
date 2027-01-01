<script lang="ts">
	import type { PageData } from './$types';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { getDateLocale, L } from '$lib/stores/locale.svelte';

	let { data }: { data: PageData } = $props();

	let autoRefresh = $state(false);
	let refreshing = $state(false);
	let source = $state('all');
	let status = $state<'all' | 'success' | 'failed'>('all');
	let period = $state('all');

	const sources = $derived([...new Set(data.events.map((e) => e.source))].sort());
	const events = $derived(
		data.events.filter(
			(e) => (source === 'all' || e.source === source) && (status === 'all' || e.success === (status === 'success')) && (period === 'all' || e.period === period)
		)
	);

	const figures = $derived.by(() => {
		const durations = events.map((e) => e.durationMs).sort((a, b) => a - b);
		const count = durations.length;
		return [
			{ label: L('Metingen', 'Measurements'), value: String(count) },
			{ label: L('Gelukt', 'Succeeded'), value: count ? `${Math.round((events.filter((e) => e.success).length / count) * 100)}%` : '–' },
			{ label: L('Gemiddeld', 'Average'), value: count ? `${Math.round(durations.reduce((a, b) => a + b, 0) / count)} ms` : '–' },
			{ label: L('95% binnen', '95% within'), value: count ? `${durations[Math.min(count - 1, Math.floor(count * 0.95))]} ms` : '–' }
		];
	});

	const perSource = $derived(
		sources.map((name) => {
			const own = data.events.filter((e) => e.source === name);
			return { name, count: own.length, average: Math.round(own.reduce((sum, e) => sum + e.durationMs, 0) / own.length) };
		})
	);

	const periodLabel = (value: string) =>
		({ today: L('vandaag', 'today'), week: L('week', 'week'), month: L('maand', 'month'), all: L('jaar', 'year') })[value] ?? value;
	const time = (timestamp: string) => new Intl.DateTimeFormat(getDateLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp));

	async function refresh() {
		if (refreshing) return;
		refreshing = true;
		await invalidateAll();
		refreshing = false;
	}

	$effect(() => {
		if (!autoRefresh) return;
		const id = setInterval(refresh, 5000);
		return () => clearInterval(id);
	});
</script>

<PageHeader
	title={L('Technische metingen', 'Technical measurements')}
	subtitle={L('Hoe snel het startscherm zijn cijfers ververst. Alleen nuttig als de app traag aanvoelt.', 'How fast the home screen refreshes its figures. Only useful when the app feels slow.')}
	seasonMenu={false}
>
	{#snippet actions()}
		<button type="button" onclick={refresh} disabled={refreshing} class="on-field">{L('Verversen', 'Refresh')}</button>
		<a href="{base}/admin" class="on-field">{L('Terug naar seizoenen', 'Back to seasons')}</a>
	{/snippet}
</PageHeader>

<div class="space-y-6">
	<section class="card p-4 sm:p-5 space-y-4">
		<dl class="grid grid-cols-2 sm:grid-cols-4 gap-4">
			{#each figures as figure (figure.label)}
				<div>
					<dt class="text-sm text-gray-600">{figure.label}</dt>
					<dd class="score text-2xl mt-1">{figure.value}</dd>
				</div>
			{/each}
		</dl>
		<label class="flex items-center gap-3 min-h-11">
			<input type="checkbox" bind:checked={autoRefresh} class="size-5 accent-solid" />
			{L('Ververs elke 5 seconden', 'Refresh every 5 seconds')}
		</label>
	</section>

	{#if data.events.length === 0}
		<p class="card p-5">{L('Er zijn nog geen metingen sinds de laatste herstart. Open eerst het startscherm als tracker.', 'There are no measurements since the last restart. Open the home screen as the tracker first.')}</p>
	{:else}
		<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
			<label class="text-sm font-medium">
				{L('Aanleiding', 'Source')}
				<select bind:value={source} class="field mt-1">
					<option value="all">{L('Alles', 'All')}</option>
					{#each sources as name}<option value={name}>{name}</option>{/each}
				</select>
			</label>
			<label class="text-sm font-medium">
				{L('Resultaat', 'Result')}
				<select bind:value={status} class="field mt-1">
					<option value="all">{L('Alles', 'All')}</option>
					<option value="success">{L('Gelukt', 'Succeeded')}</option>
					<option value="failed">{L('Mislukt', 'Failed')}</option>
				</select>
			</label>
			<label class="text-sm font-medium">
				{L('Periode', 'Period')}
				<select bind:value={period} class="field mt-1">
					<option value="all">{L('Alles', 'All')}</option>
					{#each ['today', 'week', 'month'] as value}<option {value}>{periodLabel(value)}</option>{/each}
				</select>
			</label>
		</div>

		<section class="card p-4 sm:p-5">
			<h2 class="text-lg font-bold mb-2">{L('Laatste metingen', 'Latest measurements')}</h2>
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr class="border-b text-left">
							{#each [L('Tijd', 'Time'), L('Aanleiding', 'Source'), L('Duur', 'Duration'), L('Periode', 'Period'), L('Resultaat', 'Result'), L('Rol', 'Role'), L('Internet', 'Online'), L('Wachtrij', 'Queue')] as head}
								<th scope="col" class="py-2 pr-4 font-semibold">{head}</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y">
						{#each events as event}
							<tr>
								<td class="py-2 pr-4 whitespace-nowrap">{time(event.timestamp)}</td>
								<td class="py-2 pr-4">{event.source}</td>
								<td class="py-2 pr-4 whitespace-nowrap">{event.durationMs} ms</td>
								<td class="py-2 pr-4">{periodLabel(event.period)}</td>
								<td class="py-2 pr-4 {event.success ? '' : 'text-danger-600 font-semibold'}">{event.success ? L('gelukt', 'succeeded') : L('mislukt', 'failed')}</td>
								<td class="py-2 pr-4">{event.role}</td>
								<td class="py-2 pr-4">{event.online ? L('ja', 'yes') : L('nee', 'no')}</td>
								<td class="py-2 pr-4">{event.pendingOfflineCount}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		<section class="card p-4 sm:p-5">
			<h2 class="text-lg font-bold">{L('Per aanleiding', 'By source')}</h2>
			<ul class="divide-y">
				{#each perSource as row (row.name)}
					<li class="py-2 flex justify-between gap-3">
						<span>{row.name}</span>
						<span class="text-gray-600">{L(`${row.count} keer, gemiddeld ${row.average} ms`, `${row.count} times, ${row.average} ms on average`)}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
