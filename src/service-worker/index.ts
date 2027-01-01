import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { asset, resolve } from '$app/paths';
import { self as sw } from '$app/service-worker';

// Create unique cache names
const CACHE_PREFIX = 'resolution-recap-cache';
const CACHE_NAME = `${CACHE_PREFIX}-${version}`;
/** Files with a hash in their name: they never change, so once in the cache they need no check */
const isImmutable = (path: string) => path.startsWith(`${resolve('')}_app/immutable/`);
/** Only needed now and then, and large: fetched when a page asks for it, and kept from then on */
const ON_DEMAND = /\/world\.[^/]+\.json$|archivo-(latin-ext|vietnamese|extra)-/;
const PRECACHE = [...immutable.map(({ path }) => resolve('') + path), ...assets.map(({ path }) => asset(path))].filter((path) => !ON_DEMAND.test(path));

// Install event - cache static assets
sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) =>
			Promise.all(
				PRECACHE.map(async (path) => {
					// Most files are the same as in the previous version: take those from its cache
					const known = isImmutable(path) ? await caches.match(path) : undefined;
					if (known) await cache.put(path, known);
					else await cache.add(isImmutable(path) ? path : new Request(path, { cache: 'no-cache' }));
				})
			)
		)
	);
});

// Activate event - clean up old caches
sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) await caches.delete(key);
			}
			// The request for a page goes out while this worker is still starting, which takes a moment on a phone
			await sw.registration.navigationPreload?.enable();
			// Take control of all clients immediately
			await sw.clients.claim();
		})()
	);
});

const offlinePage = () =>
	new Response('<html><body><h1>Offline</h1><p>Please check your connection.</p></body></html>', { headers: { 'Content-Type': 'text/html' } });

async function firstKept(paths: string[]): Promise<string | undefined> {
	for (const path of paths) if (await caches.match(path)) return path;
}

/** Network first, so opening the app always gives the newest page; the kept one is for when there is no connection */
async function openPage(event: FetchEvent): Promise<Response> {
	try {
		const response: Response = (await event.preloadResponse) ?? (await fetch(event.request));
		if (response.ok) {
			const copy = response.clone();
			event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)));
		}
		return response;
	} catch {
		const kept = await caches.match(event.request);
		if (kept) return kept;
		// Opening the app starts at /, which only sends people on and so is never kept
		const isStart = new URL(event.request.url).pathname === resolve('');
		const home = isStart ? await firstKept([resolve('log'), resolve('admin')]) : undefined;
		return home ? Response.redirect(home) : offlinePage();
	}
}

async function getFile(event: FetchEvent, path: string): Promise<Response> {
	const cached = await caches.match(event.request);
	if (cached) return cached;
	try {
		const response = await fetch(event.request);
		if (response.ok && (isImmutable(path) || ['style', 'script', 'image', 'font'].includes(event.request.destination))) {
			const copy = response.clone();
			event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)));
		}
		return response;
	} catch {
		return new Response('Network error', { status: 503 });
	}
}

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	// Everything from the API, photos included, and other sites go straight to the network
	if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
	event.respondWith(request.mode === 'navigate' || request.destination === 'document' ? openPage(event) : getFile(event, url.pathname));
});

// From deliver() in push.ts
sw.addEventListener('push', (event) => {
	const { title, body, tag, url, silent } = event.data?.json() ?? {};
	event.waitUntil(sw.registration.showNotification(title ?? 'Recap', { body, tag, silent: !!silent, data: url, icon: asset('icon-192.png'), badge: asset('icon-192.png') }));
});

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = new URL(resolve('') + (event.notification.data ?? '/feed').slice(1), location.origin).href;
	event.waitUntil(
		sw.clients.matchAll({ type: 'window' }).then(async (windows) => {
			const open = windows[0];
			if (!open) return sw.clients.openWindow(url);
			await open.focus();
			return open.navigate(url).catch(() => sw.clients.openWindow(url));
		})
	);
});

// Listen for messages from the client
sw.addEventListener('message', (event) => {
	if (event.data !== null && typeof event.data === 'object' && event.data.type === 'SKIP_WAITING') {
		sw.skipWaiting();
	}
});
