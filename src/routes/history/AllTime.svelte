<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import type { AllTimeStats, LegacyBadge } from '#lib/server/db/index.ts';
	import { getLocale, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { getMedal } from '#lib/ranking.ts';
	import { num, unit } from '#lib/components/person/text.ts';

	let { people }: { people: (AllTimeStats & { badges: LegacyBadge[] })[] } = $props();

	function place(rank: number): string {
		return rank === 1 ? L('Eerste', 'First') : rank === 2 ? L('Tweede', 'Second') : L('Derde', 'Third');
	}
</script>

<section class="card">
	<div class="p-4 sm:px-5">
		<h2 class="text-lg font-bold text-gray-900">{L('Wie won het vaakst?', 'Who won the most?')}</h2>
		<p class="text-sm text-gray-600">
			{L('Bij evenveel zeges telt wie het vaakst in de top 3 stond.', 'If wins are equal, the most top 3 finishes count.')}
		</p>
	</div>
	<ol class="divide-y divide-gray-200 border-t border-gray-200">
		{#each people as person, i (person.person_name)}
			{const first = $derived(i === 0 && person.championships > 0)}
			<li class="flex gap-3 p-4 sm:px-5 {first ? 'bg-gold-50' : ''}">
				<span class="score w-6 shrink-0 pt-1.5 text-center text-lg text-gray-600">{i + 1}</span>
				<div class="min-w-0 flex-1">
					<p class="text-lg font-bold text-gray-900"><Avatar name={person.person_name} emoji={person.person_emoji} /> {person.person_name}</p>
					<p class="text-sm text-gray-700">
						{Object.entries(person.by_metric)
							.map(([metric, total]) => `${num(total)} ${unit(metric, total)}`)
							.join(', ')}
					</p>
					{#if person.badges.length > 0}
						<ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800">
							{#each person.badges as badge}
								<li>
									<span aria-hidden="true">{getMedal(badge.rank)}</span>
									<span class="sr-only">{place(badge.rank)}</span>
									{badge.year}
									<ActivityIcon metric={{ name: badge.metric, emoji: badge.metric_emoji }} />
									<span class="sr-only">{translateMetric(badge.metric, getLocale())}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
				<p class="text-right">
					<span class="score block text-3xl text-gray-900">{person.championships}</span>
					<span class="text-sm text-gray-600">{person.championships === 1 ? L('zege', 'win') : L('zeges', 'wins')}</span>
				</p>
			</li>
		{/each}
	</ol>
</section>
