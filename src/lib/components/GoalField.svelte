<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { MAX_GOAL, parseGoal } from '#lib/seasonRules.ts';
	import { callApi } from '#lib/api.ts';

	interface Props {
		personId: number;
		personName: string;
		metricId: number;
		metricLabel: string;
		target: number | null;
		/** After the first week an existing goal is final; a missing one can be set once */
		locked?: boolean;
	}

	let { personId, personName, metricId, metricLabel, target, locked = false }: Props = $props();

	const final = $derived(locked && target !== null);
	let saving = $state(false);
	let saved = $state(false);
	let error = $state('');

	async function save(input: HTMLInputElement) {
		const text = input.value.trim();
		const value = text === '' || text === '0' ? 0 : parseGoal(text);
		const reset = () => (input.value = target === null ? '' : String(target));
		error = '';
		saved = false;
		if (value === (target ?? 0)) return reset();
		if (value === null) {
			error = L(`Vul een heel getal in van 1 tot en met ${MAX_GOAL}.`, `Enter a whole number from 1 to ${MAX_GOAL}.`);
			return;
		}
		if (value === 0 && !confirm(L(`Het doel van ${personName} weghalen?`, `Remove ${personName}'s goal?`))) return reset();
		if (locked && !confirm(L(`Een doel van ${value} voor ${personName} is meteen definitief. Klopt het?`, `A goal of ${value} for ${personName} is final right away. Is it correct?`))) return reset();

		saving = true;
		const result =
			value > 0
				? await callApi('goals', 'POST', { personId, metricId, target: value })
				: await callApi(`goals?personId=${personId}&metricId=${metricId}`, 'DELETE');
		saving = false;
		if (result.ok) {
			saved = true;
			await refreshAll();
		} else {
			error =
				result.status === 403
					? L('Dit doel staat vast en kan niet meer veranderen.', 'This goal is final and can no longer change.')
					: L('Het doel is niet opgeslagen. Controleer je internet en probeer het opnieuw.', 'The goal was not saved. Check your internet and try again.');
			reset();
		}
	}
</script>

{#if final}
	<div class="text-right leading-tight">
		<span class="score text-xl">{target}</span>
		<span class="block text-xs text-gray-600">{L('definitief', 'final')}</span>
	</div>
{:else}
	<div class="text-right">
		<input
			type="text"
			inputmode="numeric"
			autocomplete="off"
			value={target ?? ''}
			placeholder="–"
			aria-label={`${metricLabel}: ${L(`doel van ${personName}`, `goal for ${personName}`)}`}
			aria-invalid={error ? true : undefined}
			disabled={saving}
			onchange={(e) => save(e.currentTarget)}
			oninput={() => (saved = false)}
			class="field !w-20 text-center font-bold"
		/>
		<span role="status" class="block text-xs text-brand-600">{saved ? L('Opgeslagen', 'Saved') : ''}</span>
	</div>
{/if}
{#if error}<p role="alert" class="basis-full text-sm text-danger-600">{error}</p>{/if}
