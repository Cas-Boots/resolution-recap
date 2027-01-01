import { base } from '$app/paths';

export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported';

const registration = () => navigator.serviceWorker?.getRegistration();

/** Where this phone stands with notifications. iPhones only allow them for an app on the home screen. */
export async function pushState(): Promise<PushState> {
	const installed = matchMedia('(display-mode: standalone)').matches;
	const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return apple && !installed ? 'install' : 'unsupported';
	if (Notification.permission === 'denied') return 'blocked';
	const subscription = await (await registration())?.pushManager.getSubscription();
	return subscription && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Asks for permission, so call it straight from a tap. */
export async function enablePush(): Promise<PushState> {
	if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
	const worker = await registration();
	if (!worker) throw new Error('No service worker');
	const { publicKey } = await (await fetch(`${base}/api/push`)).json();
	const key = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
	const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
	await register(subscription);
	return 'on';
}

export interface PushChoices {
	photos: boolean;
	reminders: boolean;
}

async function register(subscription: PushSubscription): Promise<PushChoices> {
	const res = await fetch(`${base}/api/push`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(subscription)
	});
	if (!res.ok) throw new Error('Subscription refused');
	return res.json();
}

/** Tells the server again who uses this phone and in which language; it may have forgotten, or somebody else logged in. */
export async function refreshPush(): Promise<PushChoices | null> {
	const subscription = await (await registration())?.pushManager?.getSubscription();
	return subscription ? register(subscription) : null;
}

export async function choosePush(choices: PushChoices): Promise<void> {
	const subscription = await (await registration())?.pushManager.getSubscription();
	const res = await fetch(`${base}/api/push`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ endpoint: subscription?.endpoint, ...choices })
	});
	if (!res.ok) throw new Error('Not saved');
}

/** Also needed before logging out, or this phone keeps getting the group's photos. */
export async function disablePush(): Promise<void> {
	const subscription = await (await registration())?.pushManager?.getSubscription();
	if (!subscription) return;
	await fetch(`${base}/api/push`, {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ endpoint: subscription.endpoint })
	}).catch(() => {});
	await subscription.unsubscribe();
}
