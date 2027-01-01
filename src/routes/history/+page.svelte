<script lang="ts">
	import type { PageData } from './$types';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getT, L } from '#lib/stores/locale.svelte.ts';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import Seasons from './Seasons.svelte';
	import AllTime from './AllTime.svelte';
	import Outlook from './Outlook.svelte';
	import HeadToHead from './HeadToHead.svelte';
	import Timeline from './Timeline.svelte';

	let { data }: { data: PageData } = $props();

	const TAB_IDS = ['seasons', 'alltime', 'compare', 'timeline', 'predictions'] as const;
	type Tab = (typeof TAB_IDS)[number];

	const isManager = $derived(!!page.data.me?.isManager);
	const activeTab = $derived(TAB_IDS.find((id) => (isManager || id !== 'predictions') && id === page.url.searchParams.get('tab')) ?? 'seasons');
	const previousYear = $derived(data.finished ? data.yearOverYear?.[0]?.previous_year : undefined);
	const tabs = $derived<{ id: Tab; label: string }[]>([
		{ id: 'seasons', label: L('Seizoenen', 'Seasons') },
		{ id: 'alltime', label: L('Aller tijden', 'All time') },
		{ id: 'compare', label: L('Onderling', 'Head to head') },
		{ id: 'timeline', label: L('Verloop', 'Timeline') },
		...(isManager ? [{ id: 'predictions' as const, label: previousYear ? L(`Tegen ${previousYear}`, `Versus ${previousYear}`) : L('Prognose', 'Forecast') }] : [])
	]);

	function select(tab: Tab) {
		const url = new URL(page.url.href);
		url.searchParams.set('tab', tab);
		void goto(url, { replace: true, reset: false });
	}
</script>

<PageHeader
	title={getT().nav.history}
	subtitle={L('Alle eindstanden sinds 2024', 'Every final ranking since 2024')}
	seasonMenu={activeTab === 'predictions'}
/>

	<div class="space-y-5">
		<Tabs {tabs} active={activeTab} onselect={select} label={L('Onderdelen van de geschiedenis', 'History sections')} />

		{#if activeTab === 'predictions'}
			{#if data.season}
				<Outlook
					year={data.season.year}
					dayOfYear={data.dayOfYear}
					finished={data.finished}
					predictions={data.predictions}
					yearOverYear={data.yearOverYear}
					records={data.personalRecords}
					onshowseasons={() => select('seasons')}
				/>
			{:else}
				<p class="card p-6 text-gray-700">{L('Er is nog geen seizoen. Vraag de beheerder om er een te starten.', 'There is no season yet. Ask a manager to start one.')}</p>
			{/if}
		{:else if activeTab === 'seasons'}
			<Seasons seasons={data.historicalSeasons} />
		{:else if activeTab === 'alltime'}
			<AllTime people={data.allTime} />
		{:else if activeTab === 'compare'}
			<HeadToHead seasons={data.historicalSeasons} />
		{:else}
			<Timeline seasons={data.historicalSeasons} />
		{/if}
	</div>
