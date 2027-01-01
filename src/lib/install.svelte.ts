/** Chrome's offer to install the app. Not in TypeScript's own list, as only Chromium browsers have it. */
interface InstallPrompt extends Event {
	prompt(): Promise<unknown>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
	interface Window {
		/** Kept by app.html, because it can come before the page has started */
		installPrompt?: InstallPrompt | null;
	}
}

/**
 * How to get Recap on the home screen of this device: with one tap (`button`), by hand (`iphone`, `android`),
 * only after opening it in the real browser (`inApp`), or not at all, as it is there already or this is a computer (`none`).
 */
export type InstallWay = 'button' | 'iphone' | 'android' | 'inApp' | 'none';

interface Device {
	userAgent: string;
	platform: string;
	maxTouchPoints: number;
}

/** iPads say that they are a Mac, but no Mac has a touch screen. */
export const isApple = ({ userAgent, platform, maxTouchPoints }: Device): boolean => /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);

export function installWay(device: Device, state: { installed: boolean; canPrompt: boolean }): InstallWay {
	if (state.installed) return 'none';
	if (isApple(device)) return /Safari\//.test(device.userAgent) ? 'iphone' : 'inApp';
	if (!/Android/.test(device.userAgent)) return 'none';
	if (state.canPrompt) return 'button';
	return /; wv\)/.test(device.userAgent) ? 'inApp' : 'android';
}

/** Is this the app from the home screen, instead of a page in the browser? */
export const isOpenAsApp = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const INSTALLED = 'app-installed';
const LATER = 'install-later';

function remember(key: string, value: boolean) {
	try {
		if (value) localStorage.setItem(key, '1');
		else localStorage.removeItem(key);
	} catch {
		// Private mode: known until the page closes
	}
}

function remembers(key: string): boolean {
	try {
		return localStorage.getItem(key) !== null;
	} catch {
		return false;
	}
}

/** Shared by all places that show it. `way` is null until the browser was asked, so the server shows nothing. */
export const install = $state<{ way: InstallWay | null; later: boolean }>({ way: null, later: false });

function look() {
	// Chrome only offers it while the app is not there, so somebody removed it
	if (window.installPrompt) remember(INSTALLED, false);
	// On Android the app and the browser share this memory, so the browser knows too. On an iPhone they do not
	else if (isOpenAsApp()) remember(INSTALLED, true);
	install.way = installWay(navigator, { installed: isOpenAsApp() || remembers(INSTALLED), canPrompt: !!window.installPrompt });
	install.later = remembers(LATER);
}

/** For onMount. */
export function watchInstall(): () => void {
	look();
	const installed = () => {
		window.installPrompt = null;
		remember(INSTALLED, true);
		look();
	};
	window.addEventListener('install-ready', look);
	window.addEventListener('appinstalled', installed);
	return () => {
		window.removeEventListener('install-ready', look);
		window.removeEventListener('appinstalled', installed);
	};
}

/** Opens the question of the phone itself, so call it straight from a tap. */
export async function askInstall(): Promise<void> {
	const offer = window.installPrompt;
	if (!offer) return;
	await offer.prompt();
	const { outcome } = await offer.userChoice;
	// It works only once; Chrome sends a new one when it may be asked again
	window.installPrompt = null;
	if (outcome === 'accepted') remember(INSTALLED, true);
	look();
}

/** Puts the invitation away. It stays at the bottom of the log page. */
export function installLater() {
	remember(LATER, true);
	install.later = true;
}
