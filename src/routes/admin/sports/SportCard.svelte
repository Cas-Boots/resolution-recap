<script lang="ts">
	import ActivityIcon from '$lib/components/ActivityIcon.svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { groupedSports, parseSportName, sportGroupNl } from '$lib/sports';
	import { getDateLocale, getT, L } from '$lib/stores/locale.svelte';
	import type { PageData } from './$types';

	interface Props {
		sport: PageData['sports'][number];
		ondone: (message: string) => void;
		oncancel?: () => void;
	}
	let { sport, ondone, oncancel }: Props = $props();

	const EMOJI = ['🏅', '💪', '🏃', '🚶', '🧘', '🤸', '🚴', '🏊', '🌊', '⛰️', '❄️', '🏐', '🎯', '🥋', '🐎', '🛹'];
	const t = $derived(getT());

	// svelte-ignore state_referenced_locally
	let name = $state(sport.name);
	// svelte-ignore state_referenced_locally
	let emoji = $state(sport.emoji ?? '🏅');
	let into = $state('');
	let busy = $state(false);
	let error = $state('');

	const isNew = $derived(sport.status === 'new');
	const sportName = (s: { translationKey: string; englishLabel: string }) => (t.sports as Record<string, string>)[s.translationKey] ?? s.englishLabel;
	const options = $derived(groupedSports().map((g) => ({ ...g, sports: g.sports.filter((s) => s.value !== sport.value) })).filter((g) => g.sports.length > 0));
	const entries = $derived(sport.count === 1 ? L('1 log', '1 entry') : L(`${sport.count} logs`, `${sport.count} entries`));
	const lastDate = $derived(
		sport.last_date ? new Date(`${sport.last_date}T12:00:00`).toLocaleDateString(getDateLocale(), { day: 'numeric', month: 'long' }) : ''
	);

	async function send(body: object, message: string) {
		busy = true;
		error = '';
		const res = await fetch(`${base}/api/sports`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: sport.id, ...body })
		}).catch(() => null);
		if (res?.ok) {
			ondone(message);
			await invalidateAll();
		} else error = L('Dat is niet gelukt. Probeer het opnieuw.', 'That didn’t work. Try again.');
		busy = false;
	}

	function approve(event: SubmitEvent) {
		event.preventDefault();
		const neat = parseSportName(name);
		if (!neat || !emoji.trim()) return;
		void send({ action: 'approve', name: neat, emoji: emoji.trim() }, isNew ? L(`${neat} staat nu voor iedereen in de lijst.`, `${neat} is now in everyone’s list.`) : L(`${neat} is gewijzigd.`, `${neat} has been changed.`));
	}

	function merge(event: SubmitEvent) {
		event.preventDefault();
		const target = options.flatMap((g) => g.sports).find((s) => s.value === into);
		if (!target) return;
		const label = sportName(target);
		if (!confirm(L(`${entries} van ${sport.name} omzetten naar ${label}? Dit kun je niet in één keer terugdraaien.`, `Change ${entries} of ${sport.name} to ${label}? You can’t undo this in one go.`))) return;
		void send({ action: 'merge', into }, L(`${sport.name} telt nu als ${label}.`, `${sport.name} now counts as ${label}.`));
	}
</script>

<article class={isNew ? 'card p-4 sm:p-5' : ''}>
	<h3 class="text-xl font-extrabold">{sport.name}</h3>
	{#if sport.count > 0}<p class="text-gray-700">{entries} {L('van', 'by')} {sport.people?.split(',').join(', ')}, {L('laatst op', 'last on')} {lastDate}</p>{/if}

	<div class="mt-4 grid gap-6 sm:grid-cols-2">
		<form onsubmit={approve}>
			<h4 class="font-bold">{isNew ? L('Dit is een nieuwe sport', 'This is a new sport') : L('Naam en emoji', 'Name and emoji')}</h4>
			<div class="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
				<label class="text-sm font-medium">Emoji<input bind:value={emoji} maxlength="12" required class="field mt-1 h-11 text-center text-xl" /></label>
				<label class="text-sm font-medium">{L('Naam', 'Name')}<input bind:value={name} maxlength="40" required class="field mt-1" /></label>
			</div>
			<div class="mt-2 grid grid-cols-6 gap-1 sm:grid-cols-8" role="group" aria-label={L('Kies een emoji', 'Choose an emoji')}>
				{#each EMOJI as e (e)}
					<button type="button" aria-pressed={emoji === e} onclick={() => (emoji = e)} class="min-h-11 rounded-lg text-xl hover:bg-gray-100 aria-pressed:bg-brand-100"><ActivityIcon metric={{ name: '', emoji: e }} size="2.4rem" /></button>
				{/each}
			</div>
			<button type="submit" disabled={busy || !emoji.trim() || !parseSportName(name)} class="btn btn-solid mt-3 w-full">{isNew ? L('In de lijst zetten', 'Add to the list') : L('Opslaan', 'Save')}</button>
		</form>

		<form onsubmit={merge}>
			<h4 class="font-bold">{L('Of het hoort bij een andere sport', 'Or it belongs to another sport')}</h4>
			<label class="mt-2 block text-sm font-medium">
				{L('Welke sport?', 'Which sport?')}
				<select bind:value={into} required class="field mt-1">
					<option value="" disabled>{L('Kies een sport', 'Choose a sport')}</option>
					{#each options as group (group.label)}
						<optgroup label={L(sportGroupNl(group.label), group.label)}>
							{#each group.sports as s (s.value)}<option value={s.value}>{sportName(s)}</option>{/each}
						</optgroup>
					{/each}
				</select>
			</label>
			<button type="submit" disabled={busy || !into} class="btn btn-quiet mt-3 w-full">{L('Logs omzetten', 'Change entries')}</button>
		</form>
	</div>
	{#if error}<p role="alert" class="mt-3 font-medium text-danger-700">{error}</p>{/if}
	{#if oncancel}<button type="button" class="btn btn-quiet mt-3" onclick={oncancel}>{L('Annuleren', 'Cancel')}</button>{/if}
</article>
