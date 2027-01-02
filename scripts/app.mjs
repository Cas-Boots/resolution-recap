/** Runs the built app with a database of its own in a temporary folder, for smoke.mjs and the screenshots. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const PIN = 'smoke-test';

export function startApp(port, { quiet = false } = {}) {
	const url = `http://localhost:${port}`;
	const folder = mkdtempSync(path.join(tmpdir(), 'recap-app-'));
	const dbPath = path.join(folder, 'app.db');
	const server = spawn('node', ['build'], {
		env: { ...process.env, NODE_ENV: 'development', PORT: String(port), ORIGIN: url, DB_PATH: dbPath, TRACKER_PIN: PIN, ADMIN_PIN: `${PIN}-2`, AUTH_SECRET: 'x'.repeat(40), BACKUP_TOKEN: 'smoke' },
		stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit']
	});

	async function waitForStart() {
		for (let i = 0; i < 100; i++) {
			// Otherwise an older copy that still holds the port would answer
			if (server.exitCode !== null) break;
			const res = await fetch(`${url}/health`).catch(() => null);
			if (res?.ok) return;
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		throw new Error('The server does not start');
	}

	async function send(path, body, cookie = '') {
		const res = await fetch(`${url}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: url, Cookie: cookie }, body: JSON.stringify(body) });
		if (!res.ok) throw new Error(`POST /api/${path}: ${res.status} ${await res.text()}`);
		return { body: await res.json(), cookie: (res.headers.getSetCookie()[0] ?? cookie).split(';')[0] };
	}

	/** With the reserve PIN: gives the first person a PIN, makes them a manager, and logs in as them */
	async function loginAsManager() {
		await waitForStart();
		const reserve = (await send('auth', { pin: PIN })).cookie;
		const { body } = await send('people/pin', { personId: 1 }, reserve);
		await send('people/manager', { personId: 1, isManager: true }, reserve);
		return (await send('auth', { pin: body.pin })).cookie;
	}

	return {
		url,
		dbPath,
		loginAsManager,
		stop() {
			server.kill();
			rmSync(folder, { recursive: true, force: true });
		}
	};
}

/** The Chrome in CHROME_PATH, or the one of this computer */
export function openChrome() {
	const executablePath = process.env.CHROME_PATH;
	return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
}
