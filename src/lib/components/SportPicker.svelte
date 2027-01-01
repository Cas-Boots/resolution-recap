<script lang="ts">
	import ActivityIcon from '$lib/components/ActivityIcon.svelte';
	import { getT, L } from '$lib/stores/locale.svelte';
	import { canonicalSportTag, findSport, groupedSports, isListedSport, sportGroupNl } from '$lib/sports';
	import NewSport from './NewSport.svelte';

	interface Props {
		/** Value of the chosen sport, or '' */
		sport: string;
		/** Sports this person logged before, most recent first */
		recent?: string[];
	}

	let { sport = $bindable(), recent = [] }: Props = $props();

	const COMMON = ['gym', 'running', 'cycling', 'swimming', 'tennis', 'football'];
	const t = $derived(getT());
	let newSport: NewSport;

	// Six taps away at most: this person's own sports first, then the usual ones
	const shortcuts = $derived(
		[...new Set([...recent.map(canonicalSportTag), ...COMMON])]
			.map((tag) => findSport(tag))
			.filter((s) => s !== undefined && s.value !== 'other')
			.slice(0, 6)
	);
	const inShortcuts = $derived(shortcuts.some((s) => s!.value === sport));
</script>

<fieldset>
	<legend class="font-semibold mb-2">{t.log.sport}</legend>
	<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
		{#each shortcuts as s (s!.value)}
			<button type="button" class="chip" aria-pressed={sport === s!.value} onclick={() => (sport = s!.value)}>
				<ActivityIcon sport={s!.value} size="2.4rem" />
				<span class="truncate">{t.sports[s!.translationKey] ?? s!.englishLabel}</span>
			</button>
		{/each}
	</div>
	<select
		class="field mt-2"
		aria-label={L('Andere sport', 'Another sport')}
		value={inShortcuts ? '' : sport}
		onchange={(e) => {
			if (e.currentTarget.value !== '+new') sport = e.currentTarget.value;
			else {
				e.currentTarget.value = inShortcuts ? '' : sport;
				newSport.open();
			}
		}}
	>
		<option value="">{L('Andere sport…', 'Another sport…')}</option>
		<option value="+new">{L('+ Staat er niet bij', '+ Not in the list')}</option>
		{#if sport && !inShortcuts && !isListedSport(sport)}<option value={sport}>{findSport(sport)?.englishLabel ?? sport}</option>{/if}
		{#each groupedSports() as group}
			<optgroup label={L(sportGroupNl(group.label), group.label)}>
				{#each group.sports as s}
					<option value={s.value}>{t.sports[s.translationKey] ?? s.englishLabel}</option>
				{/each}
			</optgroup>
		{/each}
	</select>
	<NewSport bind:this={newSport} onchoose={(chosen) => (sport = chosen)} />
</fieldset>
