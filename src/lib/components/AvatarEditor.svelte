<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { L } from '$lib/stores/locale.svelte';
	import Camera from '@lucide/svelte/icons/camera';
	import Avatar from './Avatar.svelte';

	let { person }: { person: { id: number; name: string; emoji?: string | null } } = $props();

	const SIZE = 480;
	const hasPhoto = $derived(!!page.data.avatars?.[person.name]);
	let image = $state.raw<HTMLImageElement | null>(null);
	let canvas: HTMLCanvasElement | undefined = $state();
	let zoom = $state(1);
	/** Which part is visible: 0 = left or top edge, 1 = right or bottom edge */
	let x = $state(0.5);
	let y = $state(0.5);
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		if (!canvas || !image) return;
		const side = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
		const context = canvas.getContext('2d')!;
		context.fillStyle = '#fff';
		context.fillRect(0, 0, SIZE, SIZE);
		context.drawImage(image, (image.naturalWidth - side) * x, (image.naturalHeight - side) * y, side, side, 0, 0, SIZE, SIZE);
	});

	async function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		error = '';
		const url = URL.createObjectURL(file);
		try {
			const picked = new Image();
			picked.src = url;
			await picked.decode();
			zoom = 1;
			x = 0.5;
			y = 0.35; // faces are usually above the middle
			image = picked;
		} catch {
			error = L('Deze foto kan niet worden gelezen. Probeer een andere.', 'This photo could not be read. Try another one.');
		}
		URL.revokeObjectURL(url);
		input.value = '';
	}

	const clamp = (n: number) => Math.min(1, Math.max(0, n));
	/** Move the photo by a share of the circle's width */
	function move(dx: number, dy: number) {
		if (!image) return;
		const side = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
		const roomX = image.naturalWidth - side;
		const roomY = image.naturalHeight - side;
		if (roomX > 0) x = clamp(x - (dx * side) / roomX);
		if (roomY > 0) y = clamp(y - (dy * side) / roomY);
	}
	function dragged(event: PointerEvent & { currentTarget: HTMLCanvasElement }) {
		if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const width = event.currentTarget.clientWidth;
		move(event.movementX / width, event.movementY / width);
	}
	function pressed(event: KeyboardEvent) {
		const step = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[event.key];
		if (!step) return;
		event.preventDefault();
		move(step[0], step[1]);
	}

	async function send(method: 'POST' | 'DELETE') {
		if (method === 'DELETE' && !confirm(L('De profielfoto verwijderen?', 'Remove the profile photo?'))) return;
		busy = true;
		error = '';
		const photo = method === 'POST' ? canvas!.toDataURL('image/jpeg', 0.85).split(',')[1] : undefined;
		const res = await fetch(`${base}/api/avatar/${person.id}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: photo && JSON.stringify({ photo })
		}).catch(() => null);
		if (res?.ok) {
			image = null;
			await invalidateAll();
		} else error = L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That didn’t work. Check your internet and try again.');
		busy = false;
	}
</script>

{#if image}
	<div class="flex flex-wrap items-center gap-4">
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_interactive_element_to_noninteractive_role -->
		<canvas
			bind:this={canvas}
			width={SIZE}
			height={SIZE}
			tabindex="0"
			role="img"
			aria-label={L('Uitsnede van je foto. Verschuif met de pijltjestoetsen.', 'Crop of your photo. Move it with the arrow keys.')}
			onpointerdown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
			onpointermove={dragged}
			onkeydown={pressed}
			class="w-40 h-40 rounded-full cursor-grab touch-none"
		></canvas>
		<div class="flex-1 min-w-48 space-y-3">
			<p class="text-sm text-gray-700">{L('Sleep de foto op zijn plek.', 'Drag the photo into place.')}</p>
			<label class="block font-semibold">
				{L('Inzoomen', 'Zoom')}
				<input type="range" min="1" max="4" step="0.05" bind:value={zoom} class="block w-full h-11" />
			</label>
			<div class="flex flex-wrap gap-2">
				<button type="button" disabled={busy} onclick={() => send('POST')} class="btn btn-solid">{busy ? L('Opslaan…', 'Saving…') : L('Foto opslaan', 'Save photo')}</button>
				<button type="button" disabled={busy} onclick={() => (image = null)} class="btn btn-quiet">{L('Annuleren', 'Cancel')}</button>
			</div>
		</div>
	</div>
{:else}
	<div class="flex items-center gap-4">
		<span class="shrink-0 text-5xl leading-none"><Avatar name={person.name} emoji={person.emoji} size="4.5rem" /></span>
		<div class="flex flex-wrap gap-2">
			<label class="pick btn btn-quiet cursor-pointer">
				<Camera size={20} aria-hidden="true" />
				{hasPhoto ? L('Andere foto', 'Change photo') : L('Foto kiezen', 'Choose photo')}
				<input type="file" accept="image/*" class="sr-only" onchange={pick} disabled={busy} />
			</label>
			{#if hasPhoto}<button type="button" disabled={busy} onclick={() => send('DELETE')} class="btn btn-quiet">{L('Verwijderen', 'Remove')}</button>{/if}
		</div>
	</div>
{/if}
{#if error}<p role="alert" class="mt-2 text-danger-700 font-medium">{error}</p>{/if}

<style>
	.pick:focus-within,
	canvas:focus-visible {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	input[type='range'] {
		accent-color: var(--color-solid);
	}
</style>
