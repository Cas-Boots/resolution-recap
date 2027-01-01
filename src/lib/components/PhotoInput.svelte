<script lang="ts">
	import { compressPhoto } from '$lib/photo';
	import { getT, L } from '$lib/stores/locale.svelte';
	import Camera from '@lucide/svelte/icons/camera';

	interface Props {
		/** Base64 JPEG, or null while nothing is chosen */
		photo: string | null;
		label?: string;
	}

	let { photo = $bindable(), label }: Props = $props();

	const t = $derived(getT());
	let busy = $state(false);
	let failed = $state(false);

	async function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		busy = true;
		failed = false;
		photo = null;
		try {
			photo = await compressPhoto(file);
		} catch {
			failed = true;
		} finally {
			busy = false;
			input.value = '';
		}
	}
</script>

<div>
	<p class="font-semibold mb-2">{label ?? t.log.photo}</p>
	<label
		class="photo flex items-center gap-3 min-h-16 p-2 border-2 rounded-lg cursor-pointer font-medium {photo
			? 'border-brand-400 bg-brand-50'
			: 'border-dashed border-gray-300'}"
	>
		{#if photo}
			<img src="data:image/jpeg;base64,{photo}" alt={L('Gekozen foto', 'Chosen photo')} class="w-20 h-20 object-cover rounded" />
			<span class="underline underline-offset-4">{t.log.changePhoto}</span>
		{:else}
			<Camera size={26} aria-hidden="true" class="ml-2 shrink-0 text-brand-600" />
			<span>{busy ? L('Foto verkleinen…', 'Shrinking photo…') : t.log.addPhoto}</span>
		{/if}
		<input type="file" accept="image/*" class="sr-only" onchange={pick} disabled={busy} />
	</label>
	{#if failed}
		<p class="mt-2 text-danger-700" role="alert">{t.log.photoFailed}</p>
	{/if}
</div>

<style>
	.photo:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
</style>
