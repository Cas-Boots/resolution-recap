<script lang="ts">
	import { compressPhoto, photoDate } from '$lib/photo';
	import { L } from '$lib/stores/locale.svelte';
	import Camera from '@lucide/svelte/icons/camera';
	import Images from '@lucide/svelte/icons/images';

	interface Props {
		/** Gets a base64 JPEG and the day it was taken, if the photo says so */
		onphoto: (photo: string, takenOn: string | null) => void;
		onfail: () => void;
		/** Solid camera button: taking a photo is the next step */
		primary?: boolean;
		/** There is a photo already: offer another one */
		again?: boolean;
	}
	let { onphoto, onfail, primary = false, again = false }: Props = $props();

	let busy = $state(false);

	async function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		busy = true;
		try {
			const [photo, takenOn] = await Promise.all([compressPhoto(file), photoDate(file)]);
			onphoto(photo, takenOn);
		} catch {
			onfail();
		} finally {
			busy = false;
			input.value = '';
		}
	}
</script>

<!-- Two buttons, because newer Android versions leave the camera out when a field accepts any image -->
<div class="flex gap-2" aria-busy={busy}>
	<label class="pick btn {primary ? 'btn-solid' : 'btn-quiet'} flex-[3]">
		<Camera size={22} aria-hidden="true" class="shrink-0" />
		{busy ? L('Even wachten…', 'One moment…') : again ? L('Opnieuw', 'Retake') : L('Maak foto', 'Take photo')}
		<input type="file" accept="image/*" capture="environment" class="sr-only" onchange={pick} disabled={busy} />
	</label>
	<label class="pick btn btn-quiet flex-[2]">
		<Images size={22} aria-hidden="true" class="shrink-0" />
		{again ? L('Andere foto', 'Other photo') : L('Kies foto', 'Choose photo')}
		<input type="file" accept="image/*" class="sr-only" onchange={pick} disabled={busy} />
	</label>
</div>

<style>
	.pick {
		position: relative;
		min-height: 3.5rem;
		padding-inline: 0.75rem;
		cursor: pointer;
		white-space: nowrap;
	}
	.pick:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
</style>
