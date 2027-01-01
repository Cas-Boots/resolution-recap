<script lang="ts">
	import ActivityIcon from '$lib/components/ActivityIcon.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import type { PageData } from './$types';
	import { base } from '$app/paths';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { translateMetric } from '$lib/i18n';
	import { getDateLocale, getLocale, L } from '$lib/stores/locale.svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let { data }: { data: PageData } = $props();

	type Participant = PageData['participants'][number];

	// Two quiet weeks is a good moment to ask how someone is doing
	const isQuiet = (p: Participant) => p.daysSinceLastEntry !== null && p.daysSinceLastEntry >= 14;

	function lastLog({ lastEntry, daysSinceLastEntry }: Participant): string {
		if (!lastEntry) return L('Nog niets gelogd', 'Nothing logged yet');
		if (daysSinceLastEntry === 0) return L('Vandaag nog gelogd', 'Logged today');
		if (daysSinceLastEntry === 1) return L('Gisteren nog gelogd', 'Logged yesterday');
		if (daysSinceLastEntry !== null) return L(`Al ${daysSinceLastEntry} dagen niets gelogd`, `Nothing logged for ${daysSinceLastEntry} days`);
		const date = new Intl.DateTimeFormat(getDateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${lastEntry}T12:00:00`));
		return L(`Laatste log: ${date}`, `Last entry: ${date}`);
	}
</script>

<PageHeader title={L('Mensen', 'People')} subtitle={L('Wie logt er en wie is er stilgevallen?', 'Who is logging and who has gone quiet?')} />

{#if !data.season}
	<p class="card p-5">{L('Er is nog geen seizoen. Maak er een aan bij Seizoenen.', 'There is no season yet. Create one under Seasons.')}</p>
{:else}
	<ul class="card divide-y overflow-hidden">
		{#each data.participants as p (p.id)}
			<li>
				<!-- Opens as tracker when this device has that login -->
				<a href="{base}/person/{p.id}" data-sveltekit-reload class="flex items-center gap-3 p-4 hover:bg-gray-50">
					<span class="text-3xl"><Avatar name={p.name} emoji={p.emoji} /></span>
					<div class="flex-1 min-w-0 sm:flex sm:items-center sm:gap-6">
						<div class="min-w-0 sm:flex-1">
							<h2 class="font-bold truncate">{p.name}</h2>
							<p class="text-sm {isQuiet(p) ? 'text-danger-600 font-medium' : 'text-gray-600'}">{lastLog(p)}</p>
							{#if p.streak > 1}<p class="text-sm text-gray-600">{L(`${p.streak} dagen op rij`, `${p.streak} days in a row`)}</p>{/if}
						</div>
						<dl class="flex gap-5 mt-2 sm:mt-0">
							{#each data.metrics as metric, i (metric.id)}
								{@const { count, goal } = p.counts[i]}
								<div class="min-w-20">
									<dt class="text-xs text-gray-600"><ActivityIcon {metric} /> {translateMetric(metric.name, getLocale(), metric.nameNl)}</dt>
									<dd><span class="score text-xl">{count}</span>{#if goal}<span class="text-sm text-gray-600">{' '}{L(`van ${goal}`, `of ${goal}`)}</span>{/if}</dd>
								</div>
							{/each}
						</dl>
					</div>
					<ChevronRight size={20} class="text-gray-500 shrink-0" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
{/if}
