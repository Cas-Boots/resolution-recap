<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { createEntryWithOfflineFallback } from '#lib/stores/offlineQueue.svelte.ts';
	import { getLocale, getT, L } from '#lib/stores/locale.svelte.ts';
	import { translateMetric } from '#lib/i18n.ts';
	import { localDateString } from '#lib/seasonRules.ts';
	import { isCake, isSporting } from '#lib/metrics.ts';
	import PhotoInput from '#lib/components/PhotoInput.svelte';
	import SportPicker from '#lib/components/SportPicker.svelte';

	export interface LogResult {
		id: number | null;
		offline: boolean;
		newAchievements: { key: string; name: string; emoji: string; description?: string }[];
	}

	interface Props {
		person: { id: number; name: string; emoji?: string | null };
		metric: { id: number; name: string; name_nl?: string | null };
		needsPhoto: boolean;
		recentSports: string[];
		onlogged: (result: LogResult) => void;
		onclose: () => void;
	}

	let { person, metric, needsPhoto, recentSports, onlogged, onclose }: Props = $props();

	const t = $derived(getT());
	const isSport = $derived(isSporting(metric.name));

	let dialog: HTMLDialogElement;
	let sport = $state('');
	let photo = $state<string | null>(null);
	let busy = $state(false);
	let error = $state('');
	let duplicate = $state(false);
	const ready = $derived((!isSport || !!sport) && (!needsPhoto || !!photo));

	onMount(() => {
		dialog.showModal();
		const query = new URLSearchParams({
			personId: String(person.id),
			metricId: String(metric.id),
			entryDate: localDateString()
		});
		// Only a hint, so a failed check must not stand in the way of logging
		fetch(resolve(`api/entries/check-duplicate?${query}`), { cache: 'no-store' })
			.then((res) => (res.ok ? res.json() : null))
			.then((result) => (duplicate = !!result?.isDuplicate))
			.catch(() => {});
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!ready || busy) return;
		busy = true;
		error = '';
		try {
			const result = await createEntryWithOfflineFallback(
				person.id,
				metric.id,
				localDateString(),
				undefined,
				sport || undefined,
				photo ? [photo] : undefined
			);
			if (!result.success) {
				error = t.log.saveFailed;
				return;
			}
			const data = result.data as { id?: number; newAchievements?: LogResult['newAchievements'] } | undefined;
			onlogged({ id: data?.id ?? null, offline: !!result.offline, newAchievements: data?.newAchievements ?? [] });
			dialog.close();
		} catch {
			error = t.log.saveFailed;
		} finally {
			busy = false;
		}
	}
</script>

<dialog bind:this={dialog} {onclose} onclick={(e) => e.target === dialog && dialog.close()} aria-labelledby="quick-log-title" class="bg-surface text-gray-800">
	<form onsubmit={submit} class="p-5 space-y-5 safe-area-bottom">
		<h2 id="quick-log-title" class="text-2xl font-extrabold">
			<Avatar name={person.name} emoji={person.emoji} />
			{person.name}: {translateMetric(metric.name, getLocale(), metric.name_nl).toLowerCase()}
		</h2>

		{#if duplicate}
			<p class="rounded-lg bg-gold-50 text-gold-800 p-3">
				{L('Hier staat vandaag al een log van. Alleen doorgaan als dit een tweede keer is.', 'This is already logged today. Only continue if this is a second time.')}
			</p>
		{/if}
		{#if isSport}<SportPicker bind:sport recent={recentSports} />{/if}
		{#if needsPhoto}<PhotoInput bind:photo />{/if}
		{#if error}<p role="alert" class="rounded-lg bg-danger-50 text-danger-700 p-3">{error}</p>{/if}

		<div class="flex gap-2">
			<button type="button" onclick={() => dialog.close()} class="btn btn-quiet h-13">{L('Annuleren', 'Cancel')}</button>
			<button type="submit" disabled={!ready || busy} class="btn h-13 flex-1 text-lg text-white {isCake(metric.name) ? 'bg-cake' : 'btn-solid'}">
				{busy ? L('Opslaan…', 'Saving…') : L('Log voor vandaag', 'Log for today')}
			</button>
		</div>
	</form>
</dialog>

<style>
	dialog {
		width: 100%;
		max-width: 30rem;
		max-height: 92dvh;
		margin: auto auto 0;
		border-radius: 1rem 1rem 0 0;
		animation: rise 0.22s ease-out;
	}
	dialog::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
	@media (min-width: 640px) {
		dialog {
			margin: auto;
			border-radius: 1rem;
		}
	}
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
</style>
