<script lang="ts">
	import type { PageData } from './$types';
	import { goto, invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { getT } from '$lib/stores/locale.svelte';
	import { pushAchievementCelebrations } from '$lib/stores/celebrations.svelte';

	const t = $derived(getT());
	import { groupedSports } from '$lib/sports';
	import { localDateString, photoRequired } from '$lib/seasonRules';
	import PhotoInput from '$lib/components/PhotoInput.svelte';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const SPORT_GROUPS = $derived(
		groupedSports().map(group => ({
			label: group.label,
			sports: group.sports.map(s => ({
				value: s.value,
				label: `${s.emoji} ${t.sports[s.translationKey] ?? s.englishLabel}`
			}))
		}))
	);

	// Emoji mapping for metrics
	const METRIC_EMOJIS: Record<string, string> = {
		'sporting': '🏃',
		'reading': '📚',
		'meditating': '🧘',
		'meditation': '🧘',
		'journaling': '📝',
		'cooking': '👨‍🍳',
		'learning': '🎓',
		'exercise': '💪',
		'walking': '🚶',
		'sleeping': '😴',
		'water': '💧',
		'healthy eating': '🥗',
		'no alcohol': '🚫🍺',
		'no smoking': '🚫🚬',
		'gratitude': '🙏',
		'creative': '🎨',
		'social': '👫',
		'outdoors': '🌳',
		'music': '🎵',
		'writing': '✍️',
		'cakes eaten': '🍰'
	};

	function getMetricEmoji(metricName: string): string {
		const lower = metricName.toLowerCase();
		return METRIC_EMOJIS[lower] || '✅';
	}

	let personId = $state<number | null>(null);
	let metricId = $state<number | null>(null);
	let entryDate = $state(data.today);
	let photo = $state<string | null>(null);
	const needsPhoto = $derived(!!data.season && photoRequired(data.season.year));
	let notes = $state('');
	let selectedTag = $state<string | null>(null);
	let loading = $state(false);
	let error = $state('');
	let success = $state(false);
	let duplicateWarning = $state<{ personName: string; metricName: string; tags?: string } | null>(null);
	let skipDuplicateCheck = $state(false);
	let lastEntry = $state<{ id: number; personName: string; metricName: string; date: string } | null>(null);

	// Season date bounds
	let seasonMinDate = $derived(data.season?.year ? `${data.season.year}-01-01` : undefined);
	let seasonMaxDate = $derived(data.season?.year ? `${data.season.year}-12-31` : undefined);

	async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 5000): Promise<Response> {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

		try {
			return await fetch(input, { ...init, signal: controller.signal });
		} finally {
			clearTimeout(timeoutId);
		}
	}

	// Helper to check if a date is within the season
	function isDateInSeason(daysAgo: number): boolean {
		if (!data.season?.year) return true;
		const d = new Date();
		d.setDate(d.getDate() - daysAgo);
		return d.getFullYear() === data.season.year;
	}

	function getDateDaysAgo(daysAgo: number): string {
		const d = new Date();
		d.setDate(d.getDate() - daysAgo);
		return localDateString(d);
	}

	// Check if the selected metric is "Sporting"
	let isSportingMetric = $derived(
		!!metricId && data.metrics?.find(m => m.id === metricId)?.name?.toLowerCase() === 'sporting'
	);

	// Check for duplicates when person, metric, or date changes
	async function checkForDuplicate() {
		if (!personId || !metricId || !entryDate) {
			duplicateWarning = null;
			return;
		}
		
		try {
			const res = await fetchWithTimeout(`${base}/api/entries/check-duplicate?personId=${personId}&metricId=${metricId}&entryDate=${entryDate}`, { cache: 'no-store' }, 5000);
			if (res.ok) {
				const data = await res.json();
				if (data.isDuplicate && data.existing) {
					duplicateWarning = {
						personName: data.existing.personName,
						metricName: data.existing.metricName,
						tags: data.existing.tags
					};
				} else {
					duplicateWarning = null;
				}
			}
		} catch {
			// Ignore errors
		}
		skipDuplicateCheck = false;
	}

	// Trigger duplicate check when selection changes
	$effect(() => {
		if (personId && metricId && entryDate) {
			checkForDuplicate();
		}
	});

	function selectTag(tag: string) {
		selectedTag = selectedTag === tag ? null : tag;
	}

	$effect(() => {
		if (!isSportingMetric) {
			selectedTag = null;
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!personId || !metricId || !entryDate) {
			error = 'Please fill in all required fields';
			return;
		}

		// Validate date is within season
		if (data.season?.year) {
			const entryYear = new Date(entryDate).getFullYear();
			if (entryYear !== data.season.year) {
				error = `Date must be within the ${data.season.year} season`;
				return;
			}
		}

		if (isSportingMetric && !selectedTag) {
			error = 'Please select the specific sporting activity.';
			return;
		}

		if (needsPhoto && !photo) {
			error = t.log.photo;
			return;
		}

		loading = true;
		error = '';

		try {
			const res = await fetch(`${base}/api/entries`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					personId,
					metricId,
					entryDate,
					notes: notes.trim() || undefined,
					tags: selectedTag || undefined,
					photo: photo ?? undefined
				})
			});

			if (res.ok) {
				const result = await res.json();
				success = true;
				
				// Store last entry for undo
				const person = data.people?.find(p => p.id === personId);
				const metric = data.metrics?.find(m => m.id === metricId);
				lastEntry = {
					id: result.id,
					personName: person?.name || 'Unknown',
					metricName: metric?.name || 'Unknown',
					date: entryDate
				};
				
				// Show achievement celebration if any unlocked
				if (result.newAchievements && result.newAchievements.length > 0) {
					pushAchievementCelebrations(personId, person?.name || 'Unknown', result.newAchievements);
				}
				
				// Reset form for quick successive entries
				personId = null;
				metricId = null;
				notes = '';
				selectedTag = null;
				photo = null;
				// Keep date the same for convenience
				
				setTimeout(() => {
					success = false;
				}, 2000);
				
				await invalidateAll();
			} else {
				const data = await res.json();
				error = data.error || 'Failed to add entry';
			}
		} catch {
			error = 'Connection error';
		} finally {
			loading = false;
		}
	}
</script>

<div class="space-y-6">
	<div class="bg-surface rounded-2xl p-6 ">
		<h1 class="text-2xl font-bold text-gray-800 mb-1">➕ {t.nav.add ?? 'Add Entry'}</h1>
		{#if data.season}
			<p class="text-gray-500 ">{data.season.name}</p>
		{/if}
	</div>

	{#if !data.season}
		<div class="bg-gold-50 border border-gold-200 rounded-xl p-4 text-gold-800">
			No active season. Ask an admin to set one up.
		</div>
	{:else}
		<form onsubmit={handleSubmit} class="bg-surface rounded-xl p-6 space-y-5 ">
			<!-- Person -->
			<div>
				<p class="block text-sm font-medium text-gray-700 mb-2">Who?</p>
				<div class="flex flex-wrap gap-2" role="group" aria-label="Person selection">
					{#each data.people || [] as person}
						<button
							type="button"
							onclick={() => personId = person.id}
							class="px-4 py-2.5 text-sm font-medium rounded-xl transition-all duration-200 border-2 {personId === person.id 
								? 'bg-solid text-white border-brand-600 ' 
								: 'bg-surface text-gray-700 border-gray-200 hover:border-brand-400 hover:bg-brand-50 '}"
						>
							{person.emoji || '👤'} {person.name}
						</button>
					{/each}
				</div>
			</div>

			<!-- Metric -->
			<div>
				<p class="block text-sm font-medium text-gray-700 mb-2">What?</p>
				<div class="flex flex-wrap gap-2" role="group" aria-label="Metric selection">
					{#each data.metrics || [] as metric}
						<button
							type="button"
							onclick={() => metricId = metric.id}
							class="px-4 py-2.5 text-sm font-medium rounded-xl transition-all duration-200 border-2 {metricId === metric.id 
								? 'bg-solid text-white border-brand-600 ' 
								: 'bg-surface text-gray-700 border-gray-200 hover:border-brand-400 hover:bg-brand-50 '}"
						>
							{getMetricEmoji(metric.name)} {metric.name}
						</button>
					{/each}
				</div>
			</div>

			<!-- Activity Type (only for Sporting) -->
			{#if isSportingMetric}
				<div>
					<p class="block text-sm font-medium text-gray-700 mb-2">
						Activity Type <span class="text-gray-400 ">(select one)</span>
					</p>
					<div class="space-y-3" role="group" aria-label="Activity type selection">
						{#each SPORT_GROUPS as group}
							<div>
								<p class="text-xs font-semibold text-gray-400 mb-1">{group.label}</p>
								<div class="flex flex-wrap gap-2">
									{#each group.sports as activity}
										<button
											type="button"
											onclick={() => selectTag(activity.value)}
											class="px-3 py-2 text-sm font-medium rounded-xl transition-all duration-200 border-2 {selectedTag === activity.value
												? 'bg-solid text-white border-brand-600 '
												: 'bg-surface text-gray-700 border-gray-200 hover:border-brand-400 hover:bg-brand-50 '}"
										>
											{activity.label}
										</button>
									{/each}
								</div>
							</div>
						{/each}
					</div>
					<p class="mt-2 text-xs text-gray-500 ">Each sporting activity must be logged as a separate entry.</p>
				</div>
			{/if}

			<!-- Date -->
			<div>
				<label for="date" class="block text-sm font-medium text-gray-700 mb-2">When?</label>
				<input
					type="date"
					id="date"
					bind:value={entryDate}
					min={seasonMinDate}
					max={seasonMaxDate}
					class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-brand-500 focus:outline-none text-lg"
				/>
				{#if data.season?.year}
					<p class="mt-1 text-xs text-gray-500 ">Entries limited to {data.season.year} season</p>
				{/if}
				<div class="mt-2 flex gap-2">
					{#if isDateInSeason(0)}
						<button
							type="button"
							onclick={() => entryDate = getDateDaysAgo(0)}
							class="px-3 py-1 text-xs rounded-lg transition-all {entryDate === getDateDaysAgo(0) ? 'bg-solid text-white ' : 'bg-gray-100 hover:bg-gray-200 text-gray-700 '}"
						>
							Today
						</button>
					{/if}
					{#if isDateInSeason(1)}
						<button
							type="button"
							onclick={() => entryDate = getDateDaysAgo(1)}
							class="px-3 py-1 text-xs rounded-lg transition-all bg-gray-100 hover:bg-gray-200 text-gray-700 "
						>
							Yesterday
						</button>
					{/if}
					{#if isDateInSeason(2)}
						<button
							type="button"
							onclick={() => entryDate = getDateDaysAgo(2)}
							class="px-3 py-1 text-xs rounded-lg transition-all bg-gray-100 hover:bg-gray-200 text-gray-700 "
						>
							2 days ago
						</button>
					{/if}
				</div>
			</div>

			<!-- Notes -->
			<div>
				<label for="notes" class="block text-sm font-medium text-gray-700 mb-2">
					Notes <span class="text-gray-400 ">(optional)</span>
				</label>
				<textarea
					id="notes"
					bind:value={notes}
					rows="2"
					placeholder="Evidence details, context..."
					class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-brand-500 focus:outline-none resize-none"
				></textarea>
			</div>

			{#if needsPhoto}
				<PhotoInput bind:photo />
			{/if}

			{#if error}
				<div class="bg-danger-50 border border-danger-200 rounded-lg p-3 text-danger-700 text-sm">
					{error}
				</div>
			{/if}

			{#if duplicateWarning}
				<div class="bg-gold-50 border border-gold-200 rounded-lg p-3 text-gold-800 text-sm">
					<p class="font-semibold">⚠️ Possible duplicate!</p>
					<p>{duplicateWarning.personName} already has a {duplicateWarning.metricName} entry for this date{duplicateWarning.tags ? ` (${duplicateWarning.tags})` : ''}.</p>
				</div>
			{/if}

			{#if success}
				<div class="bg-brand-50 border border-brand-200 rounded-lg p-3 text-brand-700 text-sm flex items-center justify-between">
					<div class="flex items-center gap-2">
						<span>✅</span> Entry added successfully!
					</div>
					{#if lastEntry}
						<button
							type="button"
							onclick={async () => {
								if (!lastEntry) return;
								try {
									const res = await fetch(`${base}/api/entries`, {
										method: 'DELETE',
										headers: { 'Content-Type': 'application/json' },
										body: JSON.stringify({ id: lastEntry.id })
									});
									if (res.ok) {
										lastEntry = null;
										success = false;
										await invalidateAll();
									}
								} catch {
									// Ignore
								}
							}}
							class="text-danger-600 hover:text-danger-800 text-xs font-medium underline"
						>
							Undo
						</button>
					{/if}
				</div>
			{/if}

			<button
				type="submit"
				disabled={loading || !personId || !metricId || (isSportingMetric && !selectedTag) || (needsPhoto && !photo)}
				class="w-full py-4 {duplicateWarning ? 'bg-gold hover:bg-gold-300 ' : 'bg-solid hover:bg-solid-hover '} text-white font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-lg "
			>
				{loading ? 'Adding...' : duplicateWarning ? '⚠️ Add anyway' : '➕ Add Entry'}
			</button>
		</form>
	{/if}
</div>
