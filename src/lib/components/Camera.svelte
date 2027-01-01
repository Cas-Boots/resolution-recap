<script lang="ts">
	import { shrink } from '$lib/photo';
	import { L } from '$lib/stores/locale.svelte';
	import CameraIcon from '@lucide/svelte/icons/camera';
	import Images from '@lucide/svelte/icons/images';
	import SwitchCamera from '@lucide/svelte/icons/switch-camera';
	import X from '@lucide/svelte/icons/x';

	interface Props {
		onphoto: (photo: string) => void;
		onfail: () => void;
		/** Open the gallery, or the phone's own camera app when this one does not work */
		ongallery: () => void;
		onnative: () => void;
	}
	let { onphoto, onfail, ongallery, onnative }: Props = $props();

	let dialog: HTMLDialogElement;
	let video: HTMLVideoElement;
	let stream: MediaStream | null = null;
	let attempt = 0;
	let status = $state<'starting' | 'live' | 'failed'>('starting');
	let front = $state(false);
	let mirrored = $state(false);
	let canFlip = $state(false);
	let flash = $state(false);

	export function open() {
		dialog.showModal();
		void start();
	}

	function stop() {
		attempt++;
		stream?.getTracks().forEach((track) => track.stop());
		stream = null;
		if (video) video.srcObject = null; // already gone when the page is left
	}

	async function start() {
		stop();
		const mine = attempt;
		status = 'starting';
		try {
			const opened = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
				audio: false
			});
			// Closed or flipped while the phone was asking for permission
			if (mine !== attempt) return opened.getTracks().forEach((track) => track.stop());
			stream = opened;
			mirrored = (opened.getVideoTracks()[0].getSettings().facingMode ?? (front ? 'user' : '')) === 'user';
			video.srcObject = opened;
			await video.play();
			if (mine !== attempt) return;
			status = 'live';
			const devices = await navigator.mediaDevices.enumerateDevices();
			canFlip = devices.filter((d) => d.kind === 'videoinput').length > 1;
		} catch {
			if (mine !== attempt) return;
			stop();
			status = 'failed';
		}
	}

	function flip() {
		if (!canFlip || status !== 'live') return;
		front = !front;
		void start();
	}

	/** Takes exactly what is on the screen: the video is cropped to fill it */
	function shoot() {
		if (status !== 'live' || !video.videoWidth) return;
		try {
			const scale = Math.max(video.clientWidth / video.videoWidth, video.clientHeight / video.videoHeight);
			const width = Math.round(video.clientWidth / scale);
			const height = Math.round(video.clientHeight / scale);
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const context = canvas.getContext('2d')!;
			if (mirrored) {
				context.translate(width, 0);
				context.scale(-1, 1);
			}
			context.drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, width, height);
			const photo = shrink(canvas, width, height);
			flash = true;
			navigator.vibrate?.(20);
			setTimeout(() => {
				flash = false;
				dialog.close();
				onphoto(photo);
			}, 120);
		} catch {
			dialog.close();
			onfail();
		}
	}

	function leaveFor(next: () => void) {
		dialog.close();
		next();
	}
</script>

<!-- A phone that is locked or switched to another app must not keep filming -->
<svelte:document onvisibilitychange={() => dialog.open && (document.hidden ? stop() : void start())} />

<dialog bind:this={dialog} onclose={stop} aria-label={L('Camera', 'Camera')} class="camera">
	<!-- svelte-ignore a11y_media_has_caption -->
	<video bind:this={video} playsinline muted ondblclick={flip} class:mirrored class:hidden={status === 'failed'}></video>
	{#if flash}<div class="absolute inset-0 bg-white"></div>{/if}

	<button type="button" onclick={() => dialog.close()} aria-label={L('Camera sluiten', 'Close camera')} class="round close"><X size={28} aria-hidden="true" /></button>

	{#if status === 'failed'}
		<div class="absolute inset-0 m-auto flex h-fit max-w-sm flex-col gap-3 p-6 text-center">
			<h2 class="text-xl font-extrabold">{L('De camera gaat niet open', 'The camera does not open')}</h2>
			<p>{L('Geef deze site toegang tot de camera in de instellingen van je browser. Of gebruik een van deze:', 'Allow this site to use the camera in your browser settings. Or use one of these:')}</p>
			<button type="button" onclick={() => leaveFor(onnative)} class="btn btn-solid h-14"><CameraIcon size={22} aria-hidden="true" />{L('Camera-app van je telefoon', 'Your phone’s camera app')}</button>
			<button type="button" onclick={() => leaveFor(ongallery)} class="btn btn-quiet h-14"><Images size={22} aria-hidden="true" />{L('Foto kiezen', 'Choose photo')}</button>
		</div>
	{:else}
		<div class="controls">
			<button type="button" onclick={() => leaveFor(ongallery)} aria-label={L('Foto kiezen uit je galerij', 'Choose a photo from your gallery')} class="round"><Images size={26} aria-hidden="true" /></button>
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" autofocus onclick={shoot} disabled={status !== 'live'} aria-label={L('Foto maken', 'Take photo')} class="shutter"></button>
			<button type="button" onclick={flip} disabled={status !== 'live'} aria-label={L('Camera omdraaien', 'Flip camera')} class="round" class:invisible={!canFlip}><SwitchCamera size={26} aria-hidden="true" /></button>
		</div>
	{/if}
</dialog>

<style>
	.camera {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		overflow: hidden;
		background: #000;
		color: #fff;
	}
	video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* On a computer a phone-shaped picture, as it will look in the feed */
	@media (min-width: 640px) {
		video {
			width: auto;
			aspect-ratio: 3 / 4;
			margin-inline: auto;
		}
	}
	.mirrored {
		transform: scaleX(-1);
	}
	.hidden {
		visibility: hidden;
	}
	.round {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.45);
	}
	.close {
		position: absolute;
		top: max(0.75rem, env(safe-area-inset-top));
		left: 0.75rem;
		z-index: 1;
	}
	.controls {
		position: absolute;
		inset: auto 0 max(2rem, calc(env(safe-area-inset-bottom) + 1rem));
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 2.5rem;
	}
	.shutter {
		width: 5.25rem;
		height: 5.25rem;
		border: 6px solid #fff;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.2);
		box-shadow: 0 0 12px rgb(0 0 0 / 0.5);
		transition: transform 0.1s;
		touch-action: manipulation;
	}
	.shutter:active {
		transform: scale(0.9);
		background: #fff;
	}
	.shutter:disabled {
		opacity: 0.4;
	}
</style>
