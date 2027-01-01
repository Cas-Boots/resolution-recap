<script lang="ts">
	import { compressPhoto, photoDate } from '$lib/photo';
	import { L } from '$lib/stores/locale.svelte';
	import Camera from './Camera.svelte';
	import CameraIcon from '@lucide/svelte/icons/camera';
	import Images from '@lucide/svelte/icons/images';

	interface Props {
		/** Gets a base64 JPEG and the day it was taken, if the photo says so. `live`: taken just now in the app */
		onphoto: (photo: string, takenOn: string | null, live?: boolean) => void;
		onfail: () => void;
		/** Solid camera button: taking a photo is the next step */
		primary?: boolean;
		/** There is a photo already: offer another one */
		again?: boolean;
	}
	let { onphoto, onfail, primary = false, again = false }: Props = $props();

	let busy = $state(false);
	let camera: Camera;
	let native: HTMLInputElement;
	let gallery: HTMLInputElement;

	export function openCamera() {
		// Missing in old browsers and without https
		if ('mediaDevices' in navigator) camera.open();
		else native.click();
	}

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

<!-- The camera is our own screen; the field with `capture` opens the phone's camera app when that fails -->
<div class="flex gap-2" aria-busy={busy}>
	<button type="button" onclick={openCamera} disabled={busy} class="pick btn {primary ? 'btn-solid' : 'btn-quiet'} flex-[3]">
		<CameraIcon size={22} aria-hidden="true" class="shrink-0" />
		<span class:sr-only={again}>{busy ? L('Even wachten…', 'One moment…') : again ? L('Opnieuw', 'Retake') : L('Maak foto', 'Take photo')}</span>
	</button>
	<input bind:this={native} type="file" accept="image/*" capture="environment" class="hidden" onchange={pick} disabled={busy} />
	<label class="pick btn btn-quiet flex-[2]">
		<Images size={22} aria-hidden="true" class="shrink-0" />
		<span class:sr-only={again}>{again ? L('Andere foto', 'Other photo') : L('Kies foto', 'Choose photo')}</span>
		<input bind:this={gallery} type="file" accept="image/*" class="sr-only" onchange={pick} disabled={busy} />
	</label>
</div>
<Camera bind:this={camera} onphoto={(photo) => onphoto(photo, null, true)} {onfail} ongallery={() => gallery.click()} onnative={() => native.click()} />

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
