<script lang="ts">
	import AchievementBadge from '#lib/components/AchievementBadge.svelte';
	import Achievements from '#lib/components/Achievements.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { achievementDescription, achievementName } from '#lib/achievementText.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const count = $derived(data.achievements.filter((a) => a.date).length);
	const total = $derived(data.achievements.length);
</script>

<PageHeader title={data.year ? L(`Prestaties ${data.year}`, `Achievements ${data.year}`) : L('Prestaties', 'Achievements')}>
	{#if data.isMember}
		<p class="mt-3 flex items-center gap-x-3">
			<span class="score text-5xl">{count}</span>
			<span class="leading-snug">
				<strong class="block">{L(`van de ${total} gehaald.`, `of ${total} earned.`)}</strong>
				{#if count === 0 && !data.finished}{L('De eerste krijg je als je gaat sporten.', 'The first one comes with your first workout.')}{:else}{L('Tik op een badge voor de uitleg.', 'Tap a badge to see what it is for.')}{/if}
			</span>
		</p>
	{/if}
</PageHeader>

{#if !data.year}
	<p class="card p-6">{L('Er is nog geen seizoen.', 'There is no season yet.')}</p>
{:else}
	<div class="mx-auto max-w-lg space-y-4">
		{#if data.next.length > 0}
			<section class="card p-4 sm:p-5" aria-labelledby="next">
				<h2 id="next" class="text-xl font-extrabold">{L('Hier ben je het dichtst bij', 'What you are closest to')}</h2>
				<ul class="mt-3 space-y-3">
					{#each data.next as a (a.key)}
						<li class="flex items-center gap-4">
							<AchievementBadge achievement={a} size="3.5rem" />
							<div class="min-w-0 flex-1">
								<p class="font-bold">{achievementName(a.key)}</p>
								<p class="text-gray-700">{achievementDescription(a.key)}</p>
							</div>
							<p class="score shrink-0 text-xl">{a.count}/{a.target}</p>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<Achievements achievements={data.achievements} finished={data.finished} holders={data.holders} own={data.isMember} />

		<section class="card p-4 sm:p-5" aria-labelledby="group">
			<h2 id="group" class="text-lg font-bold">{L('De hele groep', 'The whole group')}</h2>
			<ul class="mt-2">
				{#each data.people as p (p.name)}
					<li class="flex items-center gap-3 py-1.5">
						<span class="text-2xl leading-none"><Avatar name={p.name} emoji={p.emoji} size="2.25rem" /></span>
						<span class="min-w-0 flex-1 truncate font-medium">{p.name}</span>
						<span class="score text-lg">{p.count}</span>
					</li>
				{/each}
			</ul>
		</section>
	</div>
{/if}
