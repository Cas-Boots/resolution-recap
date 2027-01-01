<script lang="ts">
	import type { PageData } from './$types';
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import Printer from '@lucide/svelte/icons/printer';
	import { daysInYear, seasonDayOfYear } from '$lib/seasonRules';
	import { getT, L } from '$lib/stores/locale.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tabs from '$lib/components/Tabs.svelte';
	import { parseDate } from '$lib/components/stats/stats';
	import EmptyState from '$lib/components/stats/EmptyState.svelte';
	import StatsOverviewTab from '$lib/components/stats/StatsOverviewTab.svelte';
	import StatsGoalsTab from '$lib/components/stats/StatsGoalsTab.svelte';
	import StatsMonthlyTab from '$lib/components/stats/StatsMonthlyTab.svelte';
	import StatsStreaksTab from '$lib/components/stats/StatsStreaksTab.svelte';
	import StatsCalendarTab from '$lib/components/stats/StatsCalendarTab.svelte';
	import StatsInsightsTab from '$lib/components/stats/StatsInsightsTab.svelte';
	import StatsCompareTab from '$lib/components/stats/StatsCompareTab.svelte';

	let { data }: { data: PageData } = $props();

	const t = $derived(getT());
	type Tab = PageData['activeTab'];

	const tabs = $derived<{ id: Tab; label: string }[]>([
		{ id: 'overview', label: t.stats.overview },
		{ id: 'goals', label: t.stats.goals },
		{ id: 'monthly', label: L('Per maand', 'By month') },
		{ id: 'streaks', label: t.stats.streaks },
		{ id: 'calendar', label: t.stats.calendar },
		{ id: 'insights', label: t.stats.insights },
		{ id: 'compare', label: t.stats.compare }
	]);

	// Mark the tab right away; its content follows once the data is in
	let pending = $state<Tab | null>(null);
	const activeTab = $derived(pending ?? data.activeTab);

	async function selectTab(tab: Tab) {
		pending = tab;
		const params = new URLSearchParams(page.url.searchParams);
		params.set('tab', tab);
		try {
			await goto(`${base}/stats?${params}`, { replaceState: true, noScroll: true, keepFocus: true });
		} finally {
			if (pending === tab) pending = null;
		}
	}

	const finished = $derived(data.season !== null && data.season.year < Number(data.today.slice(0, 4)));
	const empty = $derived(data.season !== null && data.stats.every((s) => s.count === 0));
	const title = $derived(L('De stand', 'The ranking'));
	const subtitle = $derived.by(() => {
		if (!data.season) return undefined;
		const { year } = data.season;
		const day = seasonDayOfYear(year, parseDate(data.today));
		if (finished) return L('Het jaar zit erop, dit is de uitslag.', 'The year is over, this is the result.');
		return L(`Dag ${day} van ${daysInYear(year)}`, `Day ${day} of ${daysInYear(year)}`);
	});

	/** Print in light colours, also when the app is dark. */
	function print() {
		const root = document.documentElement;
		const dark = root.classList.contains('dark');
		root.classList.remove('dark');
		window.print();
		root.classList.toggle('dark', dark);
	}
</script>

<PageHeader {title} {subtitle}>
	{#snippet actions()}
		{#if data.season && !empty}
			<button type="button" class="on-field" onclick={print}>
				<Printer size={18} aria-hidden="true" />
				{L('Print', 'Print')}
			</button>
		{/if}
	{/snippet}
</PageHeader>

{#if !data.season}
	<EmptyState
		log={false}
		title={L('Er loopt geen seizoen', 'No season is running')}
		text={L('Vraag de beheerder om een seizoen te starten.', 'Ask the admin to start a season.')}
	/>
{:else}
	<h1 class="mb-4 hidden text-2xl font-bold print:block">
		{title} {data.season.year}, {tabs.find((tab) => tab.id === data.activeTab)?.label.toLowerCase()}
	</h1>
	<Tabs {tabs} active={activeTab} onselect={selectTab} label={L('Onderdelen van de stand', 'Ranking views')} />

	<div class="mt-5 space-y-5" aria-busy={pending !== null}>
		{#if data.activeTab === 'overview'}
			<StatsOverviewTab {data} {finished} />
		{:else if data.activeTab === 'goals'}
			<StatsGoalsTab {data} {finished} />
		{:else if empty}
			<EmptyState
				title={L(`Nog niets gelogd in ${data.season.year}`, `Nothing logged in ${data.season.year} yet`)}
				text={L(
					'Hier verschijnt het overzicht zodra de eerste sportsessie of taart is gelogd. Een eerder jaar kies je rechtsboven.',
					'This view fills up once the first workout or cake is logged. Pick an earlier year at the top right.'
				)}
			/>
		{:else if data.activeTab === 'monthly'}
			<StatsMonthlyTab {data} {finished} />
		{:else if data.activeTab === 'streaks'}
			<StatsStreaksTab {data} {finished} />
		{:else if data.activeTab === 'calendar'}
			<StatsCalendarTab {data} />
		{:else if data.activeTab === 'insights'}
			<StatsInsightsTab {data} />
		{:else}
			<StatsCompareTab {data} {finished} />
		{/if}
	</div>
{/if}
