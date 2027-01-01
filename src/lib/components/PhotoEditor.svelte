<script lang="ts">
	import { tick } from 'svelte';
	import { MAX_CAPTION } from '#lib/feed.ts';
	import { COLORS, drawPhoto, drawStrokes, EMOJI_SIZE, FILTERS, GLOW, inkOn, LINE_HEIGHT, loadPhoto, renderPhoto, STICKER_SHADOW, STROKES, TEXT_SIZE, wrapText, type Edits, type Item } from '#lib/photoEdit.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import Download from '@lucide/svelte/icons/download';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Sticker from '@lucide/svelte/icons/sticker';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Type from '@lucide/svelte/icons/type';
	import Undo2 from '@lucide/svelte/icons/undo-2';

	interface Props {
		/** Base64 JPEG without anything on it */
		photo: string;
		edits: Edits;
		/** Ready-made labels about this entry, such as the sport and the day */
		labels: string[];
		/** Our own pictures of the sports; the most likely ones first */
		stickers: { tag: string; name: string; src: string }[];
	}
	let { photo, edits = $bindable(), labels, stickers }: Props = $props();

	const EMOJI = ['💪', '🔥', '😅', '🥵', '😎', '🤩', '😂', '🫠', '🥇', '🏆', '⚡', '💯', '👑', '🎉', '❤️', '👀', '🍺', '☕', '🌧️', '☀️'];
	const phrases = $derived([...labels, L('Lekker bezig!', 'Nice work!'), L('Geen excuses', 'No excuses'), L('Helemaal kapot', 'Totally wrecked'), L('Taart verdiend', 'Cake earned')]);

	let mode = $state<'view' | 'text' | 'stickers' | 'draw'>('view');
	let image = $state.raw<HTMLImageElement | null>(null);
	let box = $state({ width: 0, height: 0 }); // room for the photo
	let base: HTMLCanvasElement | undefined = $state();
	let ink: HTMLCanvasElement | undefined = $state();
	let frame: HTMLDivElement | undefined = $state();

	const ratio = $derived(image ? image.naturalWidth / image.naturalHeight : 3 / 4);
	const width = $derived(Math.min(box.width, box.height * ratio));
	const height = $derived(width / ratio);

	$effect(() => {
		const source = photo;
		void loadPhoto(source).then((loaded) => {
			if (source === photo) image = loaded;
		});
	});
	$effect(() => {
		if (!base || !image) return;
		base.width = image.naturalWidth;
		base.height = image.naturalHeight;
		drawPhoto(base, image, edits.filter);
	});
	$effect(() => {
		if (!ink || !image) return;
		ink.width = image.naturalWidth;
		ink.height = image.naturalHeight;
		drawStrokes(ink, edits.strokes);
	});

	const preview = (filter: number) => (canvas: HTMLCanvasElement) => {
		if (image) drawPhoto(canvas, image, filter);
	};

	/** Just added or touched: this one has a button to take it off */
	let selected = $state<number | null>(null);
	const chosen = $derived(edits.items.find((i) => i.id === selected));

	// --- Adding ---
	let nextId = Math.max(0, ...edits.items.map((i) => i.id)) + 1;

	function add(text: string, look: Item['look'], itemColor: string, y = 0.45) {
		// A little lower each time, so new ones do not cover each other
		edits.items.push({ id: nextId++, text, lines: look === 'emoji' ? [text] : wrapText(text), look, color: itemColor, x: 0.5, y: Math.min(0.75, y + (edits.items.length % 5) * 0.07), scale: 1, angle: 0 });
	}
	function addSticker({ tag, name, src }: Props['stickers'][number]) {
		add(name, 'emoji', '#ffffff', 0.35);
		Object.assign(edits.items.at(-1)!, { sticker: { tag, src }, scale: 1.6 });
		selected = edits.items.at(-1)!.id;
		mode = 'view';
	}
	function remove(id: number) {
		edits.items = edits.items.filter((i) => i.id !== id);
	}

	const FIRST_STICKERS = 12;
	let allStickers = $state(false);
	const shownStickers = $derived(allStickers ? stickers : stickers.slice(0, FIRST_STICKERS));

	let ownEmoji = $state('');
	function addOwnEmoji(event: SubmitEvent) {
		event.preventDefault();
		// The first whole character, so a flag or a family stays in one piece
		const first = 'Segmenter' in Intl ? [...new Intl.Segmenter().segment(ownEmoji.trim())][0]?.segment : [...ownEmoji.trim()][0];
		ownEmoji = '';
		if (!first) return;
		add(first, 'emoji', '#ffffff', 0.35);
		selected = edits.items.at(-1)!.id;
		mode = 'view';
	}

	// --- Keep a copy ---
	let saving = $state(false);
	async function keep() {
		if (saving) return;
		saving = true;
		try {
			const blob = await (await fetch(`data:image/jpeg;base64,${await renderPhoto(photo, edits)}`)).blob();
			const file = new File([blob], 'recap.jpg', { type: 'image/jpeg' });
			// On a phone the share sheet has "Save photo"; a download would end up between the files
			if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
			else {
				const url = URL.createObjectURL(blob);
				Object.assign(document.createElement('a'), { href: url, download: 'recap.jpg' }).click();
				setTimeout(() => URL.revokeObjectURL(url), 10_000);
			}
		} catch {
			// Closing the share sheet ends up here too
		}
		saving = false;
	}

	// --- Text ---
	let color = $state(COLORS[0]);
	let look = $state<'plain' | 'neon' | 'box' | 'bar'>('bar');
	let brush = $state(STROKES[1]);
	let text = $state('');
	let editingId = $state<number | null>(null);
	let textarea: HTMLTextAreaElement | undefined = $state();

	async function openText(item?: Item) {
		selected = null;
		editingId = item?.id ?? null;
		text = item?.text ?? '';
		if (item && item.look !== 'emoji') {
			color = item.color;
			look = item.look;
		}
		mode = 'text';
		await tick();
		textarea?.focus();
	}
	function pickLook(value: typeof look) {
		look = value;
		if (value === 'neon' && (color === COLORS[0] || color === COLORS[1])) color = COLORS[4]; // white and black do not glow
	}
	function saveText() {
		const lines = text.trim() ? wrapText(text) : [];
		const item = edits.items.find((i) => i.id === editingId);
		if (item && lines.length) Object.assign(item, { text, lines, look, color });
		else if (item) remove(item.id);
		else if (lines.length) add(text, look, color);
		mode = 'view';
	}

	/** Keeps text that is still being typed; for when the photo is posted or closed without "Done" */
	export function finish() {
		if (mode === 'text') saveText();
		mode = 'view';
	}

	// --- Touching: drag, pinch, draw, swipe to the next filter ---
	const pointers = new Map<number, { x: number; y: number }>();
	let active = $state<number | null>(null);
	let moved = $state(false);
	let overTrash = $state(false);
	let down = { x: 0, y: 0 };
	let wasSelected = false;
	let pinch: { distance: number; angle: number; scale: number; itemAngle: number } | null = null;

	function between() {
		const [a, b] = [...pointers.values()];
		return { distance: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
	}
	const place = (event: PointerEvent): [number, number] => {
		const r = frame!.getBoundingClientRect();
		return [(event.clientX - r.left) / r.width, (event.clientY - r.top) / r.height];
	};
	const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

	function pressed(event: PointerEvent) {
		if (mode !== 'view' && mode !== 'draw') return;
		if (pointers.size === 0) {
			down = { x: event.clientX, y: event.clientY };
			moved = false;
			const id = mode === 'view' ? (event.target as Element).closest<HTMLElement>('[data-item]')?.dataset.item : undefined;
			active = id ? Number(id) : null;
			wasSelected = selected !== null;
			selected = active;
			if (mode === 'draw') edits.strokes.push({ color, size: brush, points: [place(event)] });
		}
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		frame!.setPointerCapture(event.pointerId);
		const item = edits.items.find((i) => i.id === active);
		if (pointers.size === 2 && item) pinch = { ...between(), scale: item.scale, itemAngle: item.angle };
	}

	function dragged(event: PointerEvent) {
		const last = pointers.get(event.pointerId);
		if (!last) return;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) moved = true;
		if (mode === 'draw') {
			if (pointers.size === 1) edits.strokes.at(-1)?.points.push(place(event));
			return;
		}
		const item = edits.items.find((i) => i.id === active);
		if (!item || !moved) return;
		// With two fingers both move it, so each counts for half
		item.x = clamp(item.x + (event.clientX - last.x) / width / pointers.size, 0, 1);
		item.y = clamp(item.y + (event.clientY - last.y) / height / pointers.size, 0, 1);
		if (pinch && pointers.size === 2) {
			const now = between();
			item.scale = clamp((pinch.scale * now.distance) / pinch.distance, 0.4, 4);
			item.angle = pinch.itemAngle + now.angle - pinch.angle;
		}
		overTrash = pointers.size === 1 && item.y > 0.88 && Math.abs(item.x - 0.5) < 0.18;
	}

	function released(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return;
		pinch = null;
		if (pointers.size > 0) return;
		const item = edits.items.find((i) => i.id === active);
		const cancelled = event.type === 'pointercancel';
		if (item && overTrash) remove(item.id);
		else if (mode === 'view' && !cancelled && !moved) {
			// Tap: on text to change it, on an empty spot for new text
			if (!item && !wasSelected) void openText(); // with something selected, the first tap next to it only lets go
			else if (item && item.look !== 'emoji') void openText(item);
		} else if (mode === 'view' && !cancelled && !item) {
			const dx = event.clientX - down.x;
			if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(event.clientY - down.y)) edits.filter = (edits.filter + (dx < 0 ? 1 : FILTERS.length - 1)) % FILTERS.length;
		}
		active = null;
		overTrash = false;
	}

	function keyed(event: KeyboardEvent, item: Item) {
		const step = 0.03;
		const actions: Record<string, () => void> = {
			ArrowLeft: () => (item.x = clamp(item.x - step, 0, 1)),
			ArrowRight: () => (item.x = clamp(item.x + step, 0, 1)),
			ArrowUp: () => (item.y = clamp(item.y - step, 0, 1)),
			ArrowDown: () => (item.y = clamp(item.y + step, 0, 1)),
			'+': () => (item.scale = clamp(item.scale * 1.15, 0.4, 4)),
			'-': () => (item.scale = clamp(item.scale / 1.15, 0.4, 4)),
			Delete: () => remove(item.id),
			Backspace: () => remove(item.id),
			Enter: () => item.look !== 'emoji' && void openText(item)
		};
		if (!actions[event.key]) return;
		event.preventDefault();
		actions[event.key]();
	}
</script>

{#snippet palette()}
	<div class="flex justify-center gap-2" role="group" aria-label={L('Kleur', 'Colour')}>
		{#each COLORS as c, i}
			<button type="button" class="swatch" style="background: {c}" aria-pressed={color === c} aria-label={L(['Wit', 'Zwart', 'Geel', 'Rood', 'Roze', 'Blauw', 'Groen'][i], ['White', 'Black', 'Yellow', 'Red', 'Pink', 'Blue', 'Green'][i])} onclick={() => (color = c)}></button>
		{/each}
	</div>
{/snippet}

<div class="editor" bind:clientWidth={box.width} bind:clientHeight={box.height}>
	<!-- Everything can also be done with the buttons and the keyboard -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		bind:this={frame}
		class="frame"
		style="width: {width}px; height: {height}px"
		onpointerdown={pressed}
		onpointermove={dragged}
		onpointerup={released}
		onpointercancel={released}
	>
		<canvas bind:this={base} aria-hidden="true"></canvas>
		<canvas bind:this={ink} aria-hidden="true"></canvas>
		{#each edits.items as item (item.id)}
			<button
				type="button"
				data-item={item.id}
				class={[`item ${item.look}`, { sticker: item.sticker, selected: item.id === selected }]}
				onfocus={() => (selected = item.id)}
				onkeydown={(e) => keyed(e, item)}
				onclick={(e) => e.detail === 0 && item.look !== 'emoji' && openText(item)}
				aria-label={L(`${item.lines.join(' ')}. Verplaatsen met de pijltjes, groter of kleiner met plus en min, weg met Delete.`, `${item.lines.join(' ')}. Move with the arrow keys, resize with plus and minus, remove with Delete.`)}
				style="left: {item.x * 100}%; top: {item.y * 100}%; font-size: {(item.look === 'emoji' ? EMOJI_SIZE : TEXT_SIZE) * width * item.scale}px; line-height: {LINE_HEIGHT}; transform: translate(-50%, -50%) rotate({item.angle}deg); color: {item.look === 'box' ? inkOn(item.color) : item.look === 'neon' ? '#ffffff' : item.color}; --fill: {item.color}; --glow-size: {GLOW}em; --shadow: {STICKER_SHADOW}em; --glow: {item.color === '#101a15' ? 'rgb(255 255 255 / 0.7)' : 'rgb(0 0 0 / 0.7)'}"
			>{#if item.sticker}<img src={item.sticker.src} alt="" draggable="false" />{:else}{#each item.lines as line}<span>{line || ' '}</span>{/each}{/if}</button>
		{/each}
		{#if active !== null && moved}
			<div class={['trash', { over: overTrash }]}><Trash2 size={26} aria-hidden="true" /></div>
		{/if}
	</div>

	{#if mode === 'view' && !(active !== null && moved)}
		<div class="tools">
			<button type="button" onclick={() => openText()} class="tool"><Type size={24} aria-hidden="true" /><span>{L('Tekst', 'Text')}</span></button>
			<button type="button" onclick={() => (mode = 'stickers')} class="tool"><Sticker size={24} aria-hidden="true" /><span>{L('Stickers', 'Stickers')}</span></button>
			<button type="button" onclick={() => { mode = 'draw'; if (color === COLORS[0]) color = COLORS[3]; }} class="tool"><Pencil size={24} aria-hidden="true" /><span>{L('Tekenen', 'Draw')}</span></button>
			<button type="button" onclick={keep} disabled={saving} class="tool"><Download size={24} aria-hidden="true" /><span>{L('Bewaren', 'Keep')}</span></button>
		</div>
		{#if chosen}
			<div class="take-off">
				<button type="button" onclick={() => remove(chosen.id)} class="btn btn-danger"><Trash2 size={20} aria-hidden="true" />{chosen.look === 'emoji' ? L('Sticker weghalen', 'Remove sticker') : L('Tekst weghalen', 'Remove text')}</button>
				<button type="button" onclick={() => (selected = null)} class="btn btn-quiet">{L('Klaar', 'Done')}</button>
			</div>
		{:else}
			<div class="filters scrollbar-hide" role="group" aria-label={L('Filter', 'Filter')}>
				{#each FILTERS as filter, i}
					<button type="button" aria-pressed={edits.filter === i} onclick={() => (edits.filter = i)}>
						<canvas {@attach preview(i)} width="96" height="96" aria-hidden="true"></canvas>
						<span>{L(filter.nl, filter.en)}</span>
					</button>
				{/each}
			</div>
		{/if}
	{:else if mode === 'draw'}
		<div class="draw-top">
			<button type="button" disabled={edits.strokes.length === 0} onclick={() => edits.strokes.pop()} class="tool"><Undo2 size={24} aria-hidden="true" /><span>{L('Terug', 'Undo')}</span></button>
			{#if edits.strokes.length > 1}<button type="button" onclick={() => (edits.strokes = [])} class="tool"><Trash2 size={24} aria-hidden="true" /><span>{L('Alles wissen', 'Clear all')}</span></button>{/if}
			<button type="button" onclick={() => (mode = 'view')} class="btn btn-solid">{L('Klaar', 'Done')}</button>
		</div>
		<div class="draw-colors space-y-3">
			<div class="flex justify-center gap-2" role="group" aria-label={L('Dikte', 'Thickness')}>
				{#each STROKES as size, i}
					<button type="button" class="brush" aria-pressed={brush === size} aria-label={L(['Dun', 'Gewoon', 'Dik'][i], ['Thin', 'Normal', 'Thick'][i])} onclick={() => (brush = size)}><i style="width: {[6, 12, 22][i]}px; height: {[6, 12, 22][i]}px; background: {color}"></i></button>
				{/each}
			</div>
			{@render palette()}
		</div>
	{:else if mode === 'text'}
		<div class="panel">
			<div class="flex justify-between gap-2">
				<div class="flex gap-1" role="group" aria-label={L('Stijl', 'Style')}>
					{#each [['bar', L('Balk', 'Bar')], ['box', L('Vak', 'Box')], ['plain', L('Los', 'Plain')], ['neon', 'Neon']] as const as [value, name]}
						<button type="button" class="style" aria-pressed={look === value} onclick={() => pickLook(value)}>{name}</button>
					{/each}
				</div>
				<button type="button" onclick={saveText} class="btn btn-solid">{L('Klaar', 'Done')}</button>
			</div>
			<textarea
				bind:this={textarea}
				bind:value={text}
				maxlength={MAX_CAPTION}
				rows="3"
				aria-label={L('Tekst op de foto', 'Text on the photo')}
				placeholder={L('Typ iets…', 'Type something…')}
				class={look}
				style="--fill: {color}; --ink: {look === 'box' ? inkOn(color) : look === 'neon' ? '#ffffff' : color}; --glow-size: {GLOW}em"
			></textarea>
			{@render palette()}
			{#if editingId !== null}
				<button type="button" onclick={() => { text = ''; saveText(); }} class="btn mx-auto text-white"><Trash2 size={20} aria-hidden="true" />{L('Tekst weghalen', 'Remove text')}</button>
			{/if}
		</div>
	{:else if mode === 'stickers'}
		<div class="panel">
			<div class="flex items-center justify-between">
				<h3 class="text-xl font-extrabold">{L('Stickers', 'Stickers')}</h3>
				<button type="button" onclick={() => (mode = 'view')} class="btn btn-quiet">{L('Sluiten', 'Close')}</button>
			</div>
			<div class="flex flex-wrap gap-2">
				{#each phrases as phrase, i}
					<button type="button" class="phrase" style="background: {COLORS[[2, 0, 6, 4, 5, 3, 1][i % 7]]}; color: {inkOn(COLORS[[2, 0, 6, 4, 5, 3, 1][i % 7]])}" onclick={() => { add(phrase, 'box', COLORS[[2, 0, 6, 4, 5, 3, 1][i % 7]], 0.2); selected = edits.items.at(-1)!.id; mode = 'view'; }}>{phrase}</button>
				{/each}
			</div>
			<div class="grid grid-cols-4 gap-1 sm:grid-cols-6" role="group" aria-label={L('Sporten', 'Sports')}>
				{#each shownStickers as sticker (sticker.tag)}
					<button type="button" class="sport" onclick={() => addSticker(sticker)}><img src={sticker.src} alt="" /><span>{sticker.name}</span></button>
				{/each}
			</div>
			{#if !allStickers && stickers.length > FIRST_STICKERS}
				<button type="button" onclick={() => (allStickers = true)} class="btn btn-quiet">{L('Alle sporten', 'All sports')}</button>
			{/if}
			<form onsubmit={addOwnEmoji} class="flex gap-2">
				<input type="text" bind:value={ownEmoji} autocomplete="off" enterkeyhint="done" placeholder={L('Andere emoji van je toetsenbord', 'Another emoji from your keyboard')} aria-label={L('Andere emoji', 'Another emoji')} class="own min-w-0 flex-1" />
				{#if ownEmoji.trim()}<button type="submit" class="btn btn-solid">{L('Plak', 'Stick')}</button>{/if}
			</form>
			<div class="grid grid-cols-6 gap-1 sm:grid-cols-8">
				{#each EMOJI as emoji}
					<button type="button" class="min-h-13 rounded-lg text-3xl hover:bg-white/15" onclick={() => { add(emoji, 'emoji', '#ffffff', 0.35); selected = edits.items.at(-1)!.id; mode = 'view'; }}>{emoji}</button>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.editor {
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
		color: #fff;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.frame {
		position: relative;
		overflow: hidden;
		touch-action: none;
	}
	.frame canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.item {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		font-weight: 800;
		white-space: pre;
		cursor: grab;
		touch-action: none;
	}
	.item.sticker img {
		width: 1em;
		max-width: none;
		height: 1em;
		filter: drop-shadow(0 0 var(--shadow) rgb(0 0 0 / 0.45));
		pointer-events: none;
	}
	.item.selected {
		outline: 2px dashed #fff;
		outline-offset: 4px;
	}
	.take-off {
		position: absolute;
		inset: auto 0 1rem;
		display: flex;
		justify-content: center;
		gap: 0.5rem;
	}
	.item.plain {
		text-shadow: 0 0 0.2em var(--glow);
	}
	.item.neon {
		text-shadow: 0 0 calc(var(--glow-size) * 0.5) var(--fill), 0 0 var(--glow-size) var(--fill), 0 0 var(--glow-size) var(--fill);
	}
	.item.box {
		padding: 0.15em 0.45em;
		border-radius: 0.3em;
		background: var(--fill);
	}
	.item.bar {
		padding: 0.15em 100vw;
		background: rgb(0 0 0 / 0.55);
	}
	.trash {
		position: absolute;
		inset: auto 0 3%;
		display: grid;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		margin: auto;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.6);
		pointer-events: none;
	}
	.trash.over {
		background: var(--color-alert);
		transform: scale(1.25);
	}
	.tools,
	.draw-top {
		position: absolute;
		top: max(0.75rem, env(safe-area-inset-top));
		right: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.draw-top {
		flex-direction: row;
		align-items: center;
	}
	.tool {
		display: grid;
		justify-items: center;
		gap: 0.1rem;
		min-width: 3.75rem;
		padding: 0.5rem 0.4rem 0.35rem;
		border-radius: 0.75rem;
		background: rgb(0 0 0 / 0.5);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.tool:disabled {
		opacity: 0.5;
	}
	.filters {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		gap: 0.6rem;
		padding: 1.5rem 0.75rem 0.6rem;
		overflow-x: auto;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.65));
	}
	.filters button {
		display: grid;
		flex: none;
		justify-items: center;
		gap: 0.2rem;
		min-width: 3.5rem;
		font-size: 0.75rem;
		font-weight: 600;
	}
	.filters canvas {
		width: 3rem;
		height: 3rem;
		border: 2px solid rgb(255 255 255 / 0.6);
		border-radius: 50%;
	}
	.filters [aria-pressed='true'] canvas {
		border: 4px solid var(--color-gold);
	}
	.draw-colors {
		position: absolute;
		inset: auto 0 1rem;
	}
	.brush {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 3px solid transparent;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.5);
	}
	.brush i {
		border-radius: 50%;
		outline: 1px solid rgb(255 255 255 / 0.5);
	}
	.brush[aria-pressed='true'] {
		border-color: var(--color-gold);
	}
	.swatch {
		width: 2.5rem;
		height: 2.5rem;
		border: 3px solid rgb(255 255 255 / 0.7);
		border-radius: 50%;
	}
	.swatch[aria-pressed='true'] {
		border-color: var(--color-gold);
		transform: scale(1.18);
	}
	.panel {
		position: absolute;
		inset: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: max(0.75rem, env(safe-area-inset-top)) 0.75rem 1rem;
		overflow-y: auto;
		background: rgb(5 20 14 / 0.94);
	}
	.style {
		min-height: 2.75rem;
		padding: 0 0.8rem;
		border-radius: 0.5rem;
		font-weight: 600;
	}
	.style[aria-pressed='true'] {
		background: #fff;
		color: #101a15;
	}
	textarea {
		width: 100%;
		padding: 0.75rem;
		border-radius: 0.5rem;
		font-size: 1.6rem;
		font-weight: 800;
		line-height: 1.25;
		text-align: center;
		resize: none;
		background: transparent !important;
		color: var(--ink) !important;
		user-select: text;
		-webkit-user-select: text;
	}
	textarea.box {
		background: var(--fill) !important;
	}
	textarea.bar {
		background: rgb(0 0 0 / 0.55) !important;
	}
	textarea.neon {
		background: rgb(0 0 0 / 0.5) !important;
		text-shadow: 0 0 var(--glow-size) var(--fill), 0 0 var(--glow-size) var(--fill);
	}
	textarea.plain {
		background: rgb(255 255 255 / 0.18) !important;
	}
	.own {
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		border: 1px solid rgb(255 255 255 / 0.4) !important;
		border-radius: 0.5rem;
		background: transparent !important;
		color: #fff !important;
		font-size: 1rem;
	}
	.own::placeholder {
		color: rgb(255 255 255 / 0.75);
	}
	.sport {
		display: grid;
		align-content: start;
		justify-items: center;
		gap: 0.15rem;
		min-width: 0;
		padding: 0.35rem 0.1rem;
		border-radius: 0.5rem;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.2;
	}
	.sport:hover {
		background: rgb(255 255 255 / 0.15);
	}
	.sport img {
		width: 3.75rem;
		height: 3.75rem;
	}
	.sport span {
		max-width: 100%;
		overflow-wrap: anywhere;
		hyphens: auto;
	}
	.phrase {
		min-height: 2.75rem;
		padding: 0.3rem 0.8rem;
		border-radius: 0.6rem;
		font-weight: 800;
	}
</style>
