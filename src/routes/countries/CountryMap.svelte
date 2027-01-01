<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type * as Leaflet from 'leaflet';
	import { onMount } from 'svelte';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { L } from '#lib/stores/locale.svelte.ts';
	// Simplified outlines from the world-countries package (ODbL), so the map needs no tile server
	import worldUrl from './world.json?url';
	import type { Visited } from './types';

	let { visited }: { visited: Visited[] } = $props();

	let container: HTMLDivElement;
	let failed = $state(false);
	let lib = $state.raw<typeof Leaflet | null>(null);
	let map = $state.raw<Leaflet.Map | null>(null);
	let outlines = $state.raw<Map<string, Leaflet.Polygon> | null>(null);

	const level = (visitors: number) => (visitors >= 4 ? 3 : visitors >= 2 ? 2 : 1);
	const LEGEND = ['legend-1', 'legend-2', 'legend-3'];

	const placed = $derived(visited.filter((v) => Number.isFinite(v.country.lat) && Number.isFinite(v.country.lng)));
	const inEurope = $derived(placed.filter(({ country: c }) => c.lat > 34 && c.lat < 72 && c.lng > -25 && c.lng < 40));

	function show(places: Visited[], animate = true) {
		if (!map || !lib) return;
		map.closePopup();
		if (places.length === 0) map.fitBounds([[36, -12], [62, 32]], { animate });
		else map.fitBounds(lib.latLngBounds(places.map((v) => [v.country.lat, v.country.lng])).pad(0.1), { animate, maxZoom: 4, padding: [24, 24] });
	}

	onMount(() => {
		let gone = false;
		void (async () => {
			try {
				const leaflet = await import('leaflet');
				if (gone) return;
				const created = leaflet.map(container, {
					minZoom: 1,
					maxZoom: 6,
					zoomSnap: 0.5,
					attributionControl: false,
					zoomControl: false,
					// One finger scrolls the page past the map, two fingers move the map
					dragging: !leaflet.Browser.mobile,
					scrollWheelZoom: false,
					maxBounds: [[-65, -200], [85, 200]]
				});
				lib = leaflet;
				map = created;
				show(inEurope.length > 0 || placed.length === 0 ? inEurope : placed, false);

				const res = await fetch(worldUrl);
				if (!res.ok) throw new Error(`World map: ${res.status}`);
				const world: Record<string, [number, number][][][]> = await res.json();
				if (gone) return;
				const shapes = new Map<string, Leaflet.Polygon>();
				for (const [code, polygons] of Object.entries(world)) {
					const shape = leaflet.polygon(
						polygons.map((rings) => rings.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number]))),
						{ className: 'country', weight: 1, smoothFactor: 0.5 }
					);
					shapes.set(code, shape.addTo(created));
				}
				outlines = shapes;
			} catch {
				failed = true;
			}
		})();
		return () => {
			gone = true;
			map?.remove();
		};
	});

	function popup({ country, visitors }: Visited): HTMLElement {
		// Names come from the database: textContent keeps them text
		const element = document.createElement('div');
		const title = document.createElement('strong');
		title.textContent = `${country.flag} ${country.label}`;
		const names = document.createElement('p');
		names.textContent = visitors.map((v) => `${v.emoji}\u00a0${v.name}`).join(', ');
		element.append(title, names);
		return element;
	}

	// Colour the visited countries and put a number on each
	$effect(() => {
		if (!map || !lib) return;
		const group = lib.layerGroup().addTo(map);
		const byCode = new Map(visited.map((v) => [v.country.code, v]));

		for (const [code, shape] of outlines ?? []) {
			const visit = byCode.get(code);
			const path = shape.getElement();
			for (let i = 1; i <= 3; i++) path?.classList.toggle(`visited-${i}`, visit !== undefined && level(visit.visitors.length) === i);
			shape.unbindPopup();
			if (visit) shape.bindPopup(popup(visit), { maxWidth: 220 });
		}
		for (const visit of placed) {
			const count = visit.visitors.length;
			const label = `${visit.country.label}: ${count} ${count === 1 ? L('bezoeker', 'visitor') : L('bezoekers', 'visitors')}`;
			const marker = lib.marker([visit.country.lat, visit.country.lng], {
				icon: lib.divIcon({ className: `count count-${level(count)}`, html: String(count), iconSize: [28, 28] }),
				alt: label,
				zIndexOffset: count * 1000
			});
			marker.bindPopup(popup(visit), { maxWidth: 220 }).addTo(group);
			marker.getElement()?.setAttribute('aria-label', label);
		}
		return () => group.remove();
	});
</script>

<div class="relative isolate">
	<div bind:this={container} class="world h-80 sm:h-[26rem]" role="region" aria-label={L('Wereldkaart met bezochte landen', 'World map with visited countries')}></div>
	{#if failed}
		<p role="alert" class="absolute inset-x-4 top-4 z-10 rounded-lg bg-surface p-3 text-sm text-gray-800">
			{L('De landkaart kon niet worden geladen. Alle bezochte landen staan in de lijst hieronder.', 'The map could not be loaded. All visited countries are in the list below.')}
		</p>
	{/if}
</div>

<div class="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-5">
	{#if inEurope.length > 0 && inEurope.length < placed.length}
		<button type="button" class="btn btn-quiet" onclick={() => show(inEurope)}>{L('Europa', 'Europe')}</button>
		<button type="button" class="btn btn-quiet" onclick={() => show(placed)}>{L('Alle landen', 'All countries')}</button>
	{/if}
	<button type="button" class="btn btn-quiet ml-auto w-11" aria-label={L('Uitzoomen', 'Zoom out')} onclick={() => map?.zoomOut()}><Minus size={20} aria-hidden="true" class="shrink-0" /></button>
	<button type="button" class="btn btn-quiet w-11" aria-label={L('Inzoomen', 'Zoom in')} onclick={() => map?.zoomIn()}><Plus size={20} aria-hidden="true" class="shrink-0" /></button>
</div>

<div class="space-y-2 px-4 py-3 text-sm text-gray-700 sm:px-5">
	{#if placed.length > 0}
		<ul class="flex flex-wrap gap-x-4 gap-y-1">
			{#each [L('1 bezoeker', '1 visitor'), L('2 of 3', '2 or 3'), L('4 of meer', '4 or more')] as label, i}
				<li><span class="mr-1.5 inline-block size-3.5 rounded-[3px] align-[-2px] {LEGEND[i]}"></span>{label}</li>
			{/each}
		</ul>
	{/if}
	<p class="text-xs text-gray-600">
		<span class="hidden pointer-coarse:inline">{L('Verschuif de kaart met twee vingers.', 'Move the map with two fingers.')}</span>
		{L('Landsgrenzen: world-countries (ODbL).', 'Country outlines: world-countries (ODbL).')}
	</p>
</div>

<style>
	.world {
		--visited-1: var(--color-brand-200);
		--visited-2: var(--color-brand-300);
		--visited-3: var(--color-brand-500);
		background: var(--color-gray-100);
		font: inherit;
		z-index: 0;
	}
	.legend-1 {
		background: var(--color-brand-200);
	}
	.legend-2 {
		background: var(--color-brand-300);
	}
	.legend-3 {
		background: var(--color-brand-500);
	}
	.world :global(.country) {
		fill: var(--color-surface);
		fill-opacity: 1;
		stroke: var(--color-gray-300);
		stroke-opacity: 1;
	}
	.world :global(.visited-1) {
		fill: var(--visited-1);
	}
	.world :global(.visited-2) {
		fill: var(--visited-2);
	}
	.world :global(.visited-3) {
		fill: var(--visited-3);
	}
	.world :global(.count) {
		display: grid;
		place-items: center;
		border-radius: 50%;
		border: 2px solid var(--color-surface);
		background: var(--color-gray-900);
		color: var(--color-surface);
		font-size: 0.875rem;
		font-weight: 800;
	}
	/* A larger invisible target around the small circle */
	.world :global(.count::after) {
		content: '';
		position: absolute;
		inset: -8px;
	}
	.world :global(.leaflet-popup-content-wrapper),
	.world :global(.leaflet-popup-tip) {
		background: var(--color-surface);
		color: var(--color-gray-800);
	}
	.world :global(.leaflet-popup-content-wrapper) {
		border-radius: 0.5rem;
	}
	.world :global(.leaflet-popup-content) {
		margin: 0.75rem 2.25rem 0.75rem 0.875rem;
		font-size: 0.9375rem;
		line-height: 1.4;
	}
	.world :global(.leaflet-popup-content p) {
		margin: 0.125rem 0 0;
	}
	.world :global(.leaflet-popup-close-button) {
		width: 2.25rem !important;
		height: 2.25rem !important;
		line-height: 2.25rem !important;
		color: var(--color-gray-700) !important;
	}
</style>
