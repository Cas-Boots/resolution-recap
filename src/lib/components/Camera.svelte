<script lang="ts">
	import { tick } from 'svelte';
	import { shrink } from '#lib/photo.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import CameraIcon from '@lucide/svelte/icons/camera';
	import Images from '@lucide/svelte/icons/images';
	import SwitchCamera from '@lucide/svelte/icons/switch-camera';
	import Timer from '@lucide/svelte/icons/timer';
	import Zap from '@lucide/svelte/icons/zap';
	import ZapOff from '@lucide/svelte/icons/zap-off';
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
	/** Seconds to get in the picture when the phone leans against something */
	let timer = $state<0 | 3 | 10>(0);
	let countdown = $state(0);
	let ticking: ReturnType<typeof setInterval> | undefined;
	/** A light on the back of the phone; the selfie camera lights up the screen instead */
	let light = $state(false);
	let hasTorch = $state(false);
	const MAX_ZOOM = 5;
	let zoom = $state(1);
	let busy = false;

	/** The buttons are only made the first time it opens: a page can have a few cameras, and most visits need none */
	let opened = $state(false);

	export async function open() {
		zoom = 1;
		opened = true;
		await tick();
		if (!dialog) return; // the page was left already
		dialog.showModal();
		void start();
	}

	function stop() {
		attempt++;
		clearInterval(ticking);
		countdown = 0;
		flash = busy = false;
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
			const track = opened.getVideoTracks()[0];
			mirrored = (track.getSettings().facingMode ?? (front ? 'user' : '')) === 'user';
			hasTorch = 'torch' in (track.getCapabilities?.() ?? {});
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
		zoom = 1;
		void start();
	}

	const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
	const torch = (on: boolean) =>
		stream?.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {});

	/** Only when it works can it have the focus; otherwise enter would close the camera */
	function focusWhenLive(button: HTMLButtonElement) {
		if (status === 'live') button.focus();
	}

	/** The shutter: takes the photo now, starts the timer, or stops it */
	function press() {
		if (status !== 'live' || busy) return;
		if (countdown) {
			clearInterval(ticking);
			countdown = 0;
		} else if (timer) {
			countdown = timer;
			ticking = setInterval(() => {
				if (--countdown > 0) return;
				clearInterval(ticking);
				void shoot();
			}, 1000);
		} else void shoot();
	}

	async function shoot() {
		if (status !== 'live' || busy || !video.videoWidth) return;
		busy = true;
		const mine = attempt;
		if (light) {
			// Give the camera a moment to get used to the light
			if (mirrored) flash = true;
			else if (hasTorch) await torch(true);
			await wait(mirrored || hasTorch ? 600 : 0);
			if (mine !== attempt) return;
		}
		capture();
	}

	/** Takes exactly what is on the screen: the video is cropped to fill it */
	function capture() {
		try {
			const scale = Math.max(video.clientWidth / video.videoWidth, video.clientHeight / video.videoHeight) * zoom;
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

	// --- Pinch to zoom; double tap to flip ---
	const pointers = new Map<number, { x: number; y: number }>();
	let pinch: { distance: number; zoom: number } | null = null;
	function distance() {
		const [a, b] = [...pointers.values()];
		return Math.hypot(b.x - a.x, b.y - a.y) || 1;
	}
	function touched(event: PointerEvent) {
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (pointers.size === 2) pinch = { distance: distance(), zoom };
	}
	function touching(event: PointerEvent) {
		if (!pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (pinch && pointers.size === 2) setZoom((pinch.zoom * distance()) / pinch.distance);
	}
	function untouched(event: PointerEvent) {
		pointers.delete(event.pointerId);
		pinch = null;
	}
	const setZoom = (value: number) => (zoom = Math.min(MAX_ZOOM, Math.max(1, value)));

	function leaveFor(next: () => void) {
		dialog.close();
		next();
	}
</script>

<!-- A phone that is locked or switched to another app must not keep filming -->
<svelte:document onvisibilitychange={() => dialog.open && (document.hidden ? stop() : void start())} />

<dialog bind:this={dialog} onclose={stop} aria-label={L('Camera', 'Camera')} class="camera">
	<video
		bind:this={video}
		playsinline
		muted
		ondblclick={flip}
		onpointerdown={touched}
		onpointermove={touching}
		onpointerup={untouched}
		onpointercancel={untouched}
		onpointerleave={untouched}
		onwheel={(e) => setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}
		style="transform: scale({mirrored ? -zoom : zoom}, {zoom})"
		class={{ hidden: status === 'failed' }}
	></video>
	{#if opened}
		{#if flash}<div class="absolute inset-0 z-2 bg-white"></div>{/if}
		{#if countdown}<p class="count" role="timer" aria-live="assertive">{countdown}</p>{/if}

		<button type="button" onclick={() => dialog.close()} aria-label={L('Camera sluiten', 'Close camera')} class="round close"><X size={28} aria-hidden="true" /></button>

		{#if status === 'failed'}
			<div class="absolute inset-0 m-auto flex h-fit max-w-sm flex-col gap-3 p-6 text-center">
				<h2 class="text-xl font-extrabold">{L('De camera gaat niet open', 'The camera does not open')}</h2>
				<p>{L('Geef deze site toegang tot de camera in de instellingen van je browser. Of gebruik een van deze:', 'Allow this site to use the camera in your browser settings. Or use one of these:')}</p>
				<button type="button" onclick={() => leaveFor(onnative)} class="btn btn-solid h-14"><CameraIcon size={22} aria-hidden="true" />{L('Camera-app van je telefoon', 'Your phone’s camera app')}</button>
				<button type="button" onclick={() => leaveFor(ongallery)} class="btn btn-quiet h-14"><Images size={22} aria-hidden="true" />{L('Foto kiezen', 'Choose photo')}</button>
			</div>
		{:else}
			{#if !countdown}
				<div class="extras">
					<button type="button" aria-pressed={light} onclick={() => (light = !light)} aria-label={L('Flits', 'Flash')} class={['round', { invisible: !hasTorch && !mirrored }]}>
						{#if light}<Zap size={24} aria-hidden="true" />{:else}<ZapOff size={24} aria-hidden="true" />{/if}
					</button>
					<button type="button" aria-pressed={timer > 0} onclick={() => (timer = timer === 0 ? 3 : timer === 3 ? 10 : 0)} aria-label={timer ? L(`Zelfontspanner, ${timer} seconden`, `Self-timer, ${timer} seconds`) : L('Zelfontspanner uit', 'Self-timer off')} class="round">
						{#if timer}<span class="text-lg font-extrabold" aria-hidden="true">{timer}s</span>{:else}<Timer size={24} aria-hidden="true" />{/if}
					</button>
				</div>
			{/if}
			{#if zoom > 1.05}<button type="button" onclick={() => (zoom = 1)} aria-label={L('Zoom terugzetten', 'Reset zoom')} class="zoom">{zoom.toFixed(1)}×</button>{/if}
			<div class="controls">
				<button type="button" onclick={() => leaveFor(ongallery)} aria-label={L('Foto kiezen uit je galerij', 'Choose a photo from your gallery')} class="round"><Images size={26} aria-hidden="true" /></button>
				<button type="button" {@attach focusWhenLive} onclick={press} disabled={status !== 'live'} aria-label={countdown ? L('Zelfontspanner stoppen', 'Stop self-timer') : L('Foto maken', 'Take photo')} class={['shutter', { counting: countdown > 0 }]}></button>
				<button type="button" onclick={flip} disabled={status !== 'live'} aria-label={L('Camera omdraaien', 'Flip camera')} class={['round', { invisible: !canFlip }]}><SwitchCamera size={26} aria-hidden="true" /></button>
			</div>
		{/if}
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
	video {
		touch-action: none;
	}
	.extras {
		position: absolute;
		top: max(0.75rem, env(safe-area-inset-top));
		right: 0.75rem;
		display: flex;
		gap: 0.5rem;
	}
	.extras [aria-pressed='true'] {
		background: var(--color-gold);
		color: var(--color-gold-ink);
	}
	.count {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: 11rem;
		font-weight: 800;
		text-shadow: 0 0 24px rgb(0 0 0 / 0.6);
		pointer-events: none;
	}
	.zoom {
		position: absolute;
		inset: auto 0 max(8.5rem, calc(env(safe-area-inset-bottom) + 7.5rem));
		width: 3.75rem;
		min-height: 2.75rem;
		margin: auto;
		border-radius: 1.5rem;
		background: rgb(0 0 0 / 0.5);
		font-weight: 700;
	}
	.shutter.counting {
		border-color: var(--color-gold);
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
