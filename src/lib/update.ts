import { updated } from '$app/state';

const registration = () => navigator.serviceWorker?.getRegistration();

/** Lets a new service worker take over, and waits until it has. */
async function activate(waiting: ServiceWorker): Promise<void> {
	await new Promise<void>((done) => {
		navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true });
		setTimeout(done, 3000);
		waiting.postMessage({ type: 'SKIP_WAITING' });
	});
}

/**
 * Asks the server whether this page is still the newest version. If so, a waiting service worker can take over
 * unnoticed. If not, it keeps waiting until somebody taps the button: its files belong to the new page.
 */
async function check(): Promise<boolean> {
	const outdated = await updated.check().catch(() => false);
	const worker = await registration();
	if (!outdated && worker?.waiting && navigator.onLine) await activate(worker.waiting);
	return outdated;
}

/** Checks now, every five minutes, and when the app is opened again; phones pause timers in the background. */
export function watchForUpdates(): () => void {
	const look = () => {
		if (document.visibilityState !== 'visible') return;
		void check();
		void registration()?.then((worker) => worker?.update()).catch(() => {});
	};
	const installed = () => void check();
	look();
	const timer = setInterval(look, 5 * 60_000);
	document.addEventListener('visibilitychange', look);
	window.addEventListener('sw-installed', installed);
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', look);
		window.removeEventListener('sw-installed', installed);
	};
}

/** Opens the newest version. */
export async function loadLatest(): Promise<void> {
	const worker = await registration()?.catch(() => undefined);
	if (worker?.waiting) await activate(worker.waiting);
	location.reload();
}
