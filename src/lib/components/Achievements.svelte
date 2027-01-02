<script lang="ts">
	// All achievements as a collection of badges. A tap tells how to get one, and who has it.
	import { ACHIEVEMENTS, findAchievement, GROUPS, type Earned } from '#lib/achievements.ts';
	import { achievementDescription, achievementName, groupName, rarityText } from '#lib/achievementText.ts';
	import { formatDay } from '#lib/dates.ts';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import X from '@lucide/svelte/icons/x';
	import AchievementBadge from './AchievementBadge.svelte';
	import Avatar from './Avatar.svelte';

	interface Props {
		achievements: Earned[];
		finished: boolean;
		/** Who has what in the group, the first one first */
		holders?: Record<string, { name: string; emoji: string; date: string }[]>;
		/** False for who is nobody in the group: there is only the group to look at then */
		own?: boolean;
	}
	let { achievements, finished, holders, own = true }: Props = $props();

	let dialog: HTMLDialogElement;
	let openKey = $state<string | null>(null);
	const opened = $derived(achievements.find((a) => a.key === openKey));

	const day = (date: string, month: 'short' | 'long' = 'short') => formatDay(new Date(`${date}T12:00:00`), getDateLocale(), { day: 'numeric', month });
	const inGroup = (group: (typeof GROUPS)[number]) => achievements.filter((a) => findAchievement(a.key)?.group === group);
	const howFar = ({ count, target }: Earned) => L(`${Math.min(count, target!)} van de ${target}`, `${Math.min(count, target!)} of ${target}`);

	function status(a: Earned): string {
		if (!own) return L(`${holders?.[a.key]?.length ?? 0} keer gehaald`, `Earned by ${holders?.[a.key]?.length ?? 0}`);
		if (a.date) return day(a.date);
		if (finished) return L('Niet gehaald', 'Not earned');
		return a.target === null || a.target === 1 ? L('Nog te halen', 'To be earned') : howFar(a);
	}
	function show(key: string) {
		openKey = key;
		dialog.showModal();
	}
</script>

<div class="space-y-4">
	{#each GROUPS as group (group)}
		{const items = $derived(inGroup(group))}
		<section class="card p-4 sm:p-5" aria-labelledby="group-{group}">
			<h2 id="group-{group}" class="flex items-baseline justify-between gap-3 text-lg font-bold">
				{groupName(group)}
				{#if own}<span class="text-base font-normal text-gray-700">{L(`${items.filter((a) => a.date).length} van de ${items.length}`, `${items.filter((a) => a.date).length} of ${items.length}`)}</span>{/if}
			</h2>
			<ul class="mt-3 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4">
				{#each items as a (a.key)}
					<li>
						<button type="button" class="badge" onclick={() => show(a.key)}>
							<AchievementBadge achievement={a} {finished} />
							<span class="name">{achievementName(a.key)}</span>
							<span class="text-sm text-gray-600">{status(a)}</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<!-- A tap next to it closes it too -->
<dialog bind:this={dialog} aria-labelledby="achievement" class="sheet" onclick={(e) => e.target === dialog && dialog.close()}>
	{#if opened}
		{const who = $derived(holders?.[opened.key] ?? [])}
		<div class="p-5">
			<div class="flex items-start gap-4">
				<AchievementBadge achievement={opened} size="5rem" {finished} />
				<div class="min-w-0 flex-1 pt-1">
					<h2 id="achievement" class="text-xl font-extrabold leading-tight">{achievementName(opened.key)}</h2>
					<p class="text-gray-600">{rarityText(ACHIEVEMENTS.find((a) => a.key === opened.key)!.rarity)}</p>
				</div>
				<button type="button" onclick={() => dialog.close()} aria-label={L('Sluiten', 'Close')} class="-mr-2 -mt-2 grid h-11 w-11 place-items-center rounded-lg hover:bg-gray-100"><X size={22} aria-hidden="true" /></button>
			</div>
			<p class="mt-4 text-lg">{achievementDescription(opened.key)}.</p>
			{#if own}
				<p class="mt-1 font-semibold">
					{#if opened.date}{L('Gehaald op', 'Earned on')} {day(opened.date, 'long')}.
					{:else if !finished && opened.target === null}{findAchievement(opened.key)?.group === 'goal' ? L('Kies eerst een doel bij Loggen.', 'Choose a goal under Log first.') : L('Kan dit jaar nog niet: van vorig jaar zijn je sporten niet bekend.', 'Not possible this year: your sports of last year are not known.')}
					{:else if !finished && opened.target! > 1}{L('Nu', 'Now')} {howFar(opened)}.{/if}
				</p>
			{/if}
			{#if holders}
				<h3 class="mt-5 font-bold">{who.length > 0 ? L('Wie heeft hem?', 'Who has it?') : finished ? L('Niemand haalde deze.', 'Nobody earned this one.') : L('Nog niemand. Word jij de eerste?', 'Nobody yet. Will you be the first?')}</h3>
				<ul class="mt-1">
					{#each who as p (p.name)}
						<li class="flex items-center gap-3 py-1.5"><span class="text-2xl leading-none"><Avatar name={p.name} emoji={p.emoji} size="2.25rem" /></span><span class="min-w-0 flex-1 truncate font-medium">{p.name}</span><span class="text-gray-600">{day(p.date)}</span></li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</dialog>

<style>
	.badge {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		width: 100%;
		border-radius: 0.75rem;
		text-align: center;
		touch-action: manipulation;
	}
	.name {
		margin-top: 0.3rem;
		max-width: 100%;
		font-weight: 600;
		font-size: 0.9375rem;
		line-height: 1.2;
		overflow-wrap: break-word;
		hyphens: auto;
	}
	.sheet {
		width: min(26rem, calc(100% - 2rem));
		max-height: calc(100dvh - 2rem);
		margin: auto;
		overflow-y: auto;
		border-radius: 0.75rem;
		background: var(--color-surface);
		color: var(--color-gray-900);
	}
	.sheet::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
</style>
