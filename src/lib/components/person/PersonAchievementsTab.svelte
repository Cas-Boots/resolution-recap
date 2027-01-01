<script lang="ts">
	import type { AchievementDef, UnlockedAchievement } from '#lib/server/db/index.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { achievementText, rarityText } from './achievements';
	import { day } from './text';

	interface Props {
		achievements: UnlockedAchievement[];
		allAchievements: AchievementDef[];
		finished: boolean;
	}

	let { achievements, allAchievements, finished }: Props = $props();

	const unlockedAt = $derived(new Map(achievements.map((a) => [a.key, a.unlocked_at])));
	const unlocked = $derived(allAchievements.filter((a) => unlockedAt.has(a.key)));
	const locked = $derived(allAchievements.filter((a) => !unlockedAt.has(a.key)));
</script>

{#snippet list(items: AchievementDef[], done: boolean)}
	<ul class="grid gap-x-8 sm:grid-cols-2">
		{#each items as achievement (achievement.key)}
			{const text = $derived(achievementText(achievement))}
			<li class="flex items-center gap-3 border-t border-gray-200 py-3">
				<span class="w-10 shrink-0 text-center text-3xl {done ? '' : 'opacity-50 grayscale'}" aria-hidden="true">{achievement.emoji}</span>
				<div class="min-w-0">
					<p class="font-bold {done ? 'text-gray-900' : 'text-gray-700'}">{text.name}</p>
					<p class="text-sm text-gray-700">{text.description}</p>
					<p class="text-xs text-gray-600">
						{rarityText(achievement.rarity)}{#if done}, {L('behaald op', 'earned on')} {day(unlockedAt.get(achievement.key)!)}{/if}
					</p>
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

<div class="space-y-5">
	<section class="card p-4 sm:p-5">
		<h2 class="mb-3 flex items-baseline justify-between gap-3 text-lg font-bold text-gray-900">
			{L('Behaald', 'Earned')}
			<span class="text-base font-normal text-gray-700">{unlocked.length} {L('van de', 'of')} {allAchievements.length}</span>
		</h2>
		{#if unlocked.length > 0}
			{@render list(unlocked, true)}
		{:else}
			<p class="text-gray-700">
				{finished ? L('Geen prestaties dit seizoen.', 'No achievements this season.') : L('Nog niets behaald. De eerste krijg je al bij de eerste log.', 'Nothing earned yet. The first one comes with the very first log.')}
			</p>
		{/if}
	</section>

	{#if locked.length > 0}
		<section class="card p-4 sm:p-5">
			<h2 class="mb-3 text-lg font-bold text-gray-900">{finished ? L('Niet gehaald', 'Not earned') : L('Nog te halen', 'Still to earn')}</h2>
			{@render list(locked, false)}
		</section>
	{/if}
</div>
