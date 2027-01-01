<script lang="ts">
	import { compressPhoto } from '$lib/photo';
	import { getT } from '$lib/stores/locale.svelte';

	interface Props {
		/** Base64 JPEG, or null while nothing is chosen */
		photo: string | null;
	}

	let { photo = $bindable() }: Props = $props();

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
	<p class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t.log.photo}</p>
	<label
		class="flex items-center gap-3 p-3 border-2 border-dashed rounded-xl cursor-pointer text-sm text-gray-700 dark:text-gray-200 focus-within:border-indigo-500 {photo
			? 'border-green-400'
			: 'border-gray-300 dark:border-gray-500'}"
	>
		{#if photo}
			<img src="data:image/jpeg;base64,{photo}" alt={t.log.photo} class="w-16 h-16 object-cover rounded-lg" />
			<span>{t.log.changePhoto}</span>
		{:else}
			<span class="text-2xl">📷</span>
			<span>{busy ? '…' : t.log.addPhoto}</span>
		{/if}
		<input type="file" accept="image/*" class="sr-only" onchange={pick} disabled={busy} />
	</label>
	{#if failed}
		<p class="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">{t.log.photoFailed}</p>
	{/if}
</div>
