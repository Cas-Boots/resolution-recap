<script lang="ts">
	import { getT, L } from '#lib/stores/locale.svelte.ts';
	import PhotoButtons from './PhotoButtons.svelte';

	interface Props {
		/** Base64 JPEG, or null while nothing is chosen */
		photo: string | null;
		label?: string;
	}

	let { photo = $bindable(), label }: Props = $props();

	const t = $derived(getT());
	let failed = $state(false);
</script>

<div>
	<p class="font-semibold mb-2">{label ?? t.log.photo}</p>
	{#if photo}
		<img src="data:image/jpeg;base64,{photo}" alt={L('Gekozen foto', 'Chosen photo')} class="mb-2 w-full max-h-56 object-cover rounded-lg" />
	{/if}
	<PhotoButtons
		again={!!photo}
		onphoto={(chosen) => {
			photo = chosen;
			failed = false;
		}}
		onfail={() => (failed = true)}
	/>
	{#if failed}
		<p class="mt-2 text-danger-700" role="alert">{t.log.photoFailed}</p>
	{/if}
</div>
