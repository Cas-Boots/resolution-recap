<script lang="ts">
	import type { PageData } from './$types';
	import { base } from '$app/paths';

	interface Props { data: PageData; }
	let { data }: Props = $props();

	function borderColor(status: string) {
		if (status === 'healthy') return 'border-brand-400';
		if (status === 'warning') return 'border-gold-400';
		return 'border-danger-400';
	}

	function statusDotColor(status: string) {
		if (status === 'healthy') return 'bg-solid';
		if (status === 'warning') return 'bg-gold';
		return 'bg-alert';
	}

	function lastEntryLabel(daysSince: number | null) {
		if (daysSince === null) return 'No entries yet';
		if (daysSince === 0) return 'Last entry: today';
		if (daysSince === 1) return 'Last entry: yesterday';
		return `Last entry: ${daysSince} days ago`;
	}
</script>

<div class="space-y-6">
	{#if !data.authorized}
		<div class="bg-danger-50 border border-danger-200 rounded-xl p-6 text-danger-800">
			<h1 class="text-xl font-bold">Access Denied</h1>
			<p class="mt-1 text-sm">You do not have permission to view this page.</p>
		</div>
	{:else if !data.season}
		<div class="bg-gold-50 border border-gold-200 rounded-xl p-6 text-gold-800">
			<h1 class="text-xl font-bold">No Active Season</h1>
			<p class="mt-1 text-sm">Please activate a season from the admin panel first.</p>
		</div>
	{:else}
		<div class="bg-surface rounded-2xl p-6">
			<h1 class="text-2xl font-bold text-gray-800 ">👥 Participants — {data.season.name}</h1>
			<p class="text-gray-500 mt-1">Performance overview for all active participants</p>
		</div>

		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
			{#each data.participants as p}
				<a href="{base}/person/{p.id}" class="block">
					<div class="bg-surface rounded-xl p-5 transition-shadow border-l-4 {borderColor(p.status)}">

						<!-- Header row: emoji + name + status dot -->
						<div class="flex items-center gap-3 mb-3">
							<span class="text-3xl">{p.emoji}</span>
							<div class="flex-1">
								<div class="font-bold text-gray-800 ">{p.name}</div>
								<div class="text-xs text-gray-500 ">
									{lastEntryLabel(p.daysSinceLastEntry)}
								</div>
							</div>
							<!-- Status indicator -->
							<div class="w-3 h-3 rounded-full {statusDotColor(p.status)}"></div>
						</div>

						<!-- Stats grid: 2x2 -->
						<div class="grid grid-cols-2 gap-2 text-sm">
							<div class="bg-gray-50 rounded-lg p-2 text-center">
								<div class="font-bold text-brand-600 text-lg">{p.totalEntries}</div>
								<div class="text-xs text-gray-500 ">entries</div>
							</div>
							<div class="bg-gray-50 rounded-lg p-2 text-center">
								<div class="font-bold text-gold-500 text-lg">{p.currentStreak}</div>
								<div class="text-xs text-gray-500 ">day streak</div>
							</div>
							{#if p.consistencyPercentage !== null}
								<div class="bg-gray-50 rounded-lg p-2 text-center">
									<div class="font-bold text-gray-800 text-lg">{p.consistencyPercentage}%</div>
									<div class="text-xs text-gray-500 ">consistency</div>
								</div>
							{/if}
							{#if p.goalCompletion !== null}
								<div class="bg-gray-50 rounded-lg p-2 text-center">
									<div class="font-bold {p.goalCompletion >= 100 ? 'text-brand-600' : 'text-gray-800 '} text-lg">{p.goalCompletion}%</div>
									<div class="text-xs text-gray-500 ">goal</div>
								</div>
							{/if}
						</div>

						<!-- Streak warning badge -->
						{#if p.hasStreakWarning}
							<div class="mt-2 text-xs bg-gold-50 text-gold-700 rounded px-2 py-1">
								⚠️ Streak at risk today!
							</div>
						{/if}

						<!-- Prediction -->
						{#if p.prediction}
							<div class="mt-2 text-xs text-gray-500 ">
								Projected: {p.prediction.projected_final} total ({p.prediction.confidence} confidence)
							</div>
						{/if}

						<!-- View link indicator -->
						<div class="mt-3 text-xs text-brand-500 text-right">
							View insights →
						</div>

					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
