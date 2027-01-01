import { describe, expect, it } from 'vitest';
import { installWay } from './install.svelte';

const phone = (userAgent: string, platform = '', maxTouchPoints = 5) => ({ userAgent, platform, maxTouchPoints });
const safari = phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1');
const instagram = phone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0');
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const chrome = phone('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36');
const webview = phone('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36');
const windows = phone('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 'Win32', 10);
const fresh = { installed: false, canPrompt: false };

describe('installWay', () => {
	it('explains it on an iPhone and an iPad', () => {
		expect(installWay(safari, fresh)).toBe('iphone');
		expect(installWay(phone(mac, 'MacIntel', 5), fresh)).toBe('iphone');
	});

	it('takes one tap on Android when the browser offers it', () => {
		expect(installWay(chrome, { ...fresh, canPrompt: true })).toBe('button');
		expect(installWay(chrome, fresh)).toBe('android');
	});

	it('sends people out of the browser inside another app', () => {
		expect(installWay(instagram, fresh)).toBe('inApp');
		expect(installWay(webview, fresh)).toBe('inApp');
	});

	it('stays quiet on a computer and when the app is already there', () => {
		expect(installWay(phone(mac, 'MacIntel', 0), fresh)).toBe('none');
		expect(installWay(windows, { ...fresh, canPrompt: true })).toBe('none');
		expect(installWay(safari, { ...fresh, installed: true })).toBe('none');
		expect(installWay(chrome, { ...fresh, installed: true })).toBe('none');
	});
});
