import { browser } from '$app/environment';
import { base } from '$app/paths';

interface QueuedEntry {
	id: string;
	personId: number;
	metricId: number;
	entryDate: string;
	notes?: string;
	tags?: string;
	photos?: string[];
	/** Queued by an older version of the app */
	photo?: string;
	caption?: string;
	timestamp: number;
	attempts?: number;
}

const MAX_ATTEMPTS = 5;

const DB_NAME = 'recap-offline';
const STORE_NAME = 'pending-entries';
const DB_VERSION = 1;

let _pendingEntriesCount = $state(0);
let _isOnline = $state(true);

export function getPendingEntriesCount(): number { return _pendingEntriesCount; }
export function getIsOnline(): boolean { return _isOnline; }

let db: IDBDatabase | null = null;
let dbInitPromise: Promise<IDBDatabase> | null = null;
let syncInFlight: Promise<{ synced: number; failed: number }> | null = null;
let listenersInitialized = false;
let onlineHandler: (() => void) | null = null;
let offlineHandler: (() => void) | null = null;

async function initDB(): Promise<IDBDatabase> {
	if (db) return db;
	if (dbInitPromise) return dbInitPromise;

	dbInitPromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onerror = () => {
			dbInitPromise = null;
			reject(request.error);
		};
		request.onsuccess = () => {
			db = request.result;
			resolve(db);
		};

		request.onupgradeneeded = (event) => {
			const database = (event.target as IDBOpenDBRequest).result;
			if (!database.objectStoreNames.contains(STORE_NAME)) {
				database.createObjectStore(STORE_NAME, { keyPath: 'id' });
			}
		};
	});
	return dbInitPromise;
}

export async function queueEntry(entry: Omit<QueuedEntry, 'timestamp'>): Promise<string> {
	if (!browser) return '';

	const database = await initDB();
	const queuedEntry: QueuedEntry = {
		...entry,
		timestamp: Date.now(),
		attempts: 0
	};

	return new Promise((resolve, reject) => {
		const tx = database.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const request = store.add(queuedEntry);

		request.onsuccess = () => {
			updatePendingCount();
			resolve(queuedEntry.id);
		};
		request.onerror = () => reject(request.error);
	});
}

export async function getPendingEntries(): Promise<QueuedEntry[]> {
	if (!browser) return [];

	const database = await initDB();

	return new Promise((resolve, reject) => {
		const tx = database.transaction(STORE_NAME, 'readonly');
		const store = tx.objectStore(STORE_NAME);
		const request = store.getAll();

		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function updateQueueEntry(entry: QueuedEntry): Promise<void> {
	if (!browser) return;
	const database = await initDB();
	return new Promise((resolve, reject) => {
		const tx = database.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const request = store.put(entry);
		request.onsuccess = () => resolve();
		request.onerror = () => reject(request.error);
	});
}

export async function removeFromQueue(id: string): Promise<void> {
	if (!browser) return;

	const database = await initDB();

	return new Promise((resolve, reject) => {
		const tx = database.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const request = store.delete(id);

		request.onsuccess = () => {
			updatePendingCount();
			resolve();
		};
		request.onerror = () => reject(request.error);
	});
}

async function updatePendingCount(): Promise<void> {
	const entries = await getPendingEntries();
	_pendingEntriesCount = entries.length;
}

export async function syncPendingEntries(): Promise<{ synced: number; failed: number }> {
	if (!browser || !navigator.onLine) return { synced: 0, failed: 0 };

	if (syncInFlight) return syncInFlight;

	syncInFlight = (async () => {
		const entries = await getPendingEntries();
		let synced = 0;
		let failed = 0;

		for (const entry of entries) {
			try {
				const res = await fetch(`${base}/api/entries`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						clientId: entry.id,
						personId: entry.personId,
						metricId: entry.metricId,
						entryDate: entry.entryDate,
						notes: entry.notes,
						tags: entry.tags,
						photos: entry.photos ?? (entry.photo ? [entry.photo] : undefined),
						caption: entry.caption
					})
				});

				if (res.ok) {
					await removeFromQueue(entry.id);
					synced++;
				} else if (res.status === 401 || res.status === 403) {
					// Logged out, or somebody else is logged in on this device: keep it for its owner
					failed++;
				} else if (res.status >= 400 && res.status < 500) {
					const updated = { ...entry, attempts: (entry.attempts ?? 0) + 1 };
					if (updated.attempts >= MAX_ATTEMPTS) {
						await removeFromQueue(entry.id);
					} else {
						await updateQueueEntry(updated);
					}
					failed++;
				} else {
					failed++;
				}
			} catch {
				failed++;
			}
		}

		const remaining = await getPendingEntries();
		// Only go again for entries queued meanwhile; failed ones wait for the next sync
		if (failed === 0 && remaining.length > 0 && navigator.onLine) {
			syncInFlight = null;
			return syncPendingEntries().then(r => ({ synced: synced + r.synced, failed: failed + r.failed }));
		}

		return { synced, failed };
	})().finally(() => {
		syncInFlight = null;
	});

	return syncInFlight;
}

export function initOfflineSupport(): (() => void) | void {
	if (!browser) return;
	if (listenersInitialized) return;
	listenersInitialized = true;

	_isOnline = navigator.onLine;

	onlineHandler = async () => {
		_isOnline = true;
		const result = await syncPendingEntries();
		if (result.synced > 0) {
			console.log(`Synced ${result.synced} offline entries`);
		}

		window.dispatchEvent(
			new CustomEvent('offline-sync-complete', {
				detail: result
			})
		);
	};

	offlineHandler = () => {
		_isOnline = false;
	};

	window.addEventListener('online', onlineHandler);
	window.addEventListener('offline', offlineHandler);

	updatePendingCount();

	return () => {
		if (!onlineHandler || !offlineHandler) return;
		window.removeEventListener('online', onlineHandler);
		window.removeEventListener('offline', offlineHandler);
		onlineHandler = null;
		offlineHandler = null;
		listenersInitialized = false;
	};
}

export async function createEntryWithOfflineFallback(
	personId: number,
	metricId: number,
	entryDate: string,
	notes?: string,
	tags?: string,
	photos?: string[],
	caption?: string
): Promise<{ success: boolean; offline: boolean; data?: unknown; queueId?: string }> {
	if (!browser) return { success: false, offline: false };

	// Lets the server recognise it when it arrives twice: now, and later from the queue
	const id = crypto.randomUUID();
	if (navigator.onLine) {
		try {
			const res = await fetch(`${base}/api/entries`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ clientId: id, personId, metricId, entryDate, notes, tags, photos, caption })
			});
			if (res.ok) {
				const data = await res.json();
				return { success: true, offline: false, data };
			}
			if (res.status >= 400 && res.status < 500) {
				return { success: false, offline: false };
			}
		} catch {
			// Network error — fall through to offline queue
		}
	}

	const queueId = await queueEntry({ id, personId, metricId, entryDate, notes, tags, photos, caption });
	return { success: true, offline: true, queueId };
}
