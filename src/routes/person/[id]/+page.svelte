<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { base } from '$app/paths';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { getLocale, getT, L } from '$lib/stores/locale.svelte';
	import { translateMetric } from '$lib/i18n';
	import { metricEmoji } from '$lib/metrics';
	import { getMedal } from '$lib/ranking';
	import YearForecast from '$lib/components/YearForecast.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import Tabs from '$lib/components/Tabs.svelte';
	import Tally from '$lib/components/Tally.svelte';
	import PersonOverviewTab from '$lib/components/person/PersonOverviewTab.svelte';
	import PersonInsightsTab from '$lib/components/person/PersonInsightsTab.svelte';
	import PersonCalendarTab from '$lib/components/person/PersonCalendarTab.svelte';
	import PersonCompareTab from '$lib/components/person/PersonCompareTab.svelte';
	import PersonAchievementsTab from '$lib/components/person/PersonAchievementsTab.svelte';
	import PersonHistoryEditor from '$lib/components/person/PersonHistoryEditor.svelte';
	import { firstTag, num, unit } from '$lib/components/person/text';

	let { data }: { data: PageData } = $props();

	const TAB_IDS = ['overview', 'insights', 'calendar', 'achievements', 'compare'] as const;
	type Tab = (typeof TAB_IDS)[number];

	const activeTab = $derived(TAB_IDS.find((id) => id === page.url.searchParams.get('tab')) ?? 'overview');
	const tabs = $derived<{ id: Tab; label: string }[]>([
		{ id: 'overview', label: getT().stats.overview },
		{ id: 'insights', label: L('Inzichten', 'Insights') },
		{ id: 'calendar', label: getT().stats.calendar },
		{ id: 'achievements', label: getT().achievements.title },
		{ id: 'compare', label: L('Vergelijken', 'Compare') }
	]);

	function select(tab: Tab) {
		void goto(`?tab=${tab}`, { replaceState: true, noScroll: true, keepFocus: true });
	}

	const isAdmin = $derived(page.data.role === 'admin');
	const entries = $derived(data.entries ?? []);

	const metricTotals = $derived.by(() => {
		const totals: Record<string, number> = {};
		for (const entry of entries) totals[entry.metric_name] = (totals[entry.metric_name] || 0) + 1;
		return totals;
	});

	const sportMetric = $derived(data.metrics?.find((m) => m.name.toLowerCase() === 'sporting'));
	const sportEntries = $derived(entries.filter((e) => e.metric_id === sportMetric?.id));
	const sportTotal = $derived(sportEntries.length);
	const sportGoal = $derived(data.goals?.find((g) => g.metric_id === sportMetric?.id)?.target ?? null);

	const sportCounts = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const entry of sportEntries) {
			const tag = firstTag(entry.tags);
			if (tag) counts.set(tag, (counts.get(tag) || 0) + 1);
		}
		return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
	});

	const goalText = $derived.by(() => {
		if (!sportGoal) return data.finished ? L('Zonder doel', 'No goal set') : L('Nog geen doel gekozen', 'No goal set yet');
		const extra = sportTotal - sportGoal;
		if (extra === 0) return L(`Doel van ${sportGoal} precies gehaald`, `Hit the goal of ${sportGoal} exactly`);
		if (extra > 0) return L(`Doel van ${sportGoal} gehaald, ${extra} extra`, `Beat the goal of ${sportGoal} by ${extra}`);
		return data.finished ? L(`${-extra} te weinig voor het doel van ${sportGoal}`, `${-extra} short of the goal of ${sportGoal}`) : L(`Nog ${-extra} tot het doel van ${sportGoal}`, `${-extra} to go to the goal of ${sportGoal}`);
	});

	function share() {
		if (!data.person || !data.season) return;
		const lines = [`*${data.person.emoji} ${L(`${data.person.name} in ${data.season.year}`, `${data.person.name}'s ${data.season.year}`)}*`, ''];
		for (const metric of data.metrics ?? []) {
			lines.push(`${metricEmoji(metric.name, metric.emoji)} ${translateMetric(metric.name, getLocale(), metric.name_nl)}: ${metricTotals[metric.name] ?? 0}`);
		}
		if (sportGoal) lines.push(`🎯 ${goalText}`);
		if (data.achievements?.length) lines.push(`🏅 ${getT().achievements.title}: ${data.achievements.length} ${L('van de', 'of')} ${data.allAchievements?.length}`);
		window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
	}
</script>

{#snippet back()}
	<a href="{base}{isAdmin ? '/admin/people' : '/stats'}" class="on-field">
		<ArrowLeft size={18} aria-hidden="true" />
		<span class="max-sm:sr-only">{isAdmin ? L('Naar mensen', 'To people') : L('Naar de stand', 'To the standings')}</span>
	</a>
{/snippet}

{#snippet otherPeople(title: string)}
	<section class="card p-4 sm:p-5">
		<h2 class="mb-3 text-lg font-bold text-gray-900">{title}</h2>
		<div class="flex flex-wrap gap-2">
			{#each data.people as other (other.id)}
				{#if other.id !== data.person?.id}
					<a href="{base}/person/{other.id}{activeTab === 'overview' ? '' : `?tab=${activeTab}`}" class="chip"><Avatar name={other.name} emoji={other.emoji} /> {other.name}</a>
				{/if}
			{/each}
		</div>
	</section>
{/snippet}

{#if !data.season}
	<PageHeader title={L('Geen seizoen', 'No season')} actions={back} />
	<p class="card p-6 text-gray-700">{L('Er is nog geen seizoen. Vraag de beheerder om er een te starten.', 'There is no season yet. Ask the admin to start one.')}</p>
{:else if !data.person}
	<PageHeader title={L('Niet gevonden', 'Not found')} subtitle={L('Deze persoon bestaat niet of doet niet meer mee.', 'This person does not exist or no longer takes part.')} actions={back} />
	{@render otherPeople(L('Kies iemand anders', 'Pick someone else'))}
{:else}
	{@const season = data.season}
	{@const person = data.person}
	<PageHeader title={person.name} {person}>
		{#snippet actions()}
			{@render back()}
			{#if data.role === 'tracker'}
				<button type="button" class="on-field" aria-label={L('Delen via WhatsApp', 'Share on WhatsApp')} onclick={share}>
					<Share2 size={18} aria-hidden="true" />
					<span class="max-sm:sr-only">{getT().share}</span>
				</button>
			{/if}
		{/snippet}

		<div class="mt-4 flex items-end gap-3">
			<span class="score text-7xl">{num(sportTotal)}</span>
			<p class="pb-0.5 leading-snug">
				<span class="block text-lg font-semibold">{unit('Sporting', sportTotal)}</span>
				<span class="text-white/85">{goalText}</span>
			</p>
		</div>
		{#if sportTotal > 0 || sportGoal}
			<Tally count={sportTotal} target={sportGoal} size={18} class="mt-4" />
		{/if}

		{#if data.legacyBadges.length > 0}
			<ul class="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
				{#each data.legacyBadges as badge}
					<li>
						{getMedal(badge.rank)}
						{badge.year}, {translateMetric(badge.metric, getLocale()).toLowerCase()}
					</li>
				{/each}
			</ul>
		{/if}
	</PageHeader>

	<div class="space-y-5">
		<Tabs {tabs} active={activeTab} onselect={select} label={L(`Onderdelen over ${person.name}`, `Sections about ${person.name}`)} />

		{#if activeTab === 'overview'}
			{#if data.forecast}<YearForecast forecast={data.forecast} name={person.name} />{/if}
			<PersonOverviewTab
				name={person.name}
				finished={data.finished}
				dayOfYear={data.dayOfYear}
				playerStats={data.playerStats}
				metrics={data.metrics}
				sportId={sportMetric?.id ?? null}
				goals={data.goals}
				streaks={data.streaks}
				consistency={data.consistency}
				prediction={data.prediction}
				yearOverYear={data.yearOverYear}
				streakWarnings={data.streakWarnings}
				{sportCounts}
				{metricTotals}
				onShowInsights={() => select('insights')}
			/>
			{#if data.role === 'tracker'}
				{#key `${person.id}-${season.id}`}
					<PersonHistoryEditor {entries} metrics={data.metrics} {person} year={season.year} />
				{/key}
			{/if}
		{:else if activeTab === 'insights'}
			<PersonInsightsTab
				progress={!data.forecast}
				sportDates={sportEntries.map((e) => e.entry_date)}
				year={season.year}
				lastDay={data.dayOfYear}
				{sportGoal}
				name={person.name}
				{sportCounts}
				calendarData={data.calendarData}
				personalBests={data.personalBests}
				metrics={data.metrics}
			/>
		{:else if activeTab === 'calendar'}
			<PersonCalendarTab calendarData={data.calendarData} {entries} metrics={data.metrics} year={season.year} />
		{:else if activeTab === 'achievements'}
			<PersonAchievementsTab achievements={data.achievements} allAchievements={data.allAchievements} finished={data.finished} />
		{:else}
			{#key person.id}
				<PersonCompareTab comparisons={data.comparisons} metrics={data.metrics} {person} {metricTotals} sportName={sportMetric?.name ?? ''} finished={data.finished} />
			{/key}
		{/if}

		{#if data.people.length > 1}
			{@render otherPeople(L('Bekijk iemand anders', 'See someone else'))}
		{/if}
	</div>
{/if}
