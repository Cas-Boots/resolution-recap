/**
 * Starts the built app with an empty database and opens every page, logged in as a manager. Finds what
 * the type check and the tests cannot: a build that does not start, a page that fails, missing styles,
 * and in a browser whether the buttons work.
 *
 *     npm run build && npm run smoke
 *
 * Uses the Chrome of this computer, or the one in CHROME_PATH. Without one it only says so, except in CI.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { openChrome, startApp } from './app.mjs';

const app = startApp(4199);
const URL = app.url;
const problems = [];

/** Every page without a parameter, from the folders in src/routes */
function pages(folder = 'src/routes', route = '') {
	return readdirSync(folder, { withFileTypes: true }).flatMap((file) => {
		if (file.isDirectory()) return file.name.startsWith('[') ? [] : pages(path.join(folder, file.name), `${route}/${file.name}`);
		return file.name === '+page.svelte' ? [route || '/'] : [];
	});
}

const styles = new Map();
async function readStyles(html, page) {
	const links = [...html.matchAll(/<link[^>]*href="([^"]+\.css)"[^>]*>/g)].filter(([tag]) => !/\bdisabled\b/.test(tag));
	const files = await Promise.all(
		links.map(async ([, href]) => {
			const address = new globalThis.URL(href, URL + page).href;
			if (!styles.has(address)) styles.set(address, fetch(address).then((res) => res.text()));
			return styles.get(address);
		})
	);
	return files.join('\n') + [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(([, css]) => css).join('\n');
}

async function check(page, cookie) {
	const res = await fetch(URL + page, { headers: { Cookie: cookie } });
	const html = await res.text();
	if (!res.ok) return problems.push(`${page}: status ${res.status}`);
	const css = await readStyles(html, page);
	// Svelte only gives an element such a class when there is a style for it
	const missing = new Set((html.match(/\bsvelte-[a-z0-9]{5,7}\b/g) ?? []).filter((name) => !css.includes(name)));
	if (missing.size > 0) problems.push(`${page}: no styles for ${[...missing].join(', ')}`);
}

async function openBrowser() {
	try {
		return await openChrome();
	} catch (error) {
		if (process.env.CI) throw error;
		console.warn('⚠️  No Chrome found, so the buttons are not checked. Set CHROME_PATH to where it is.');
	}
}

/** The menu is on every page and only opens when the page has really started. */
async function checkInBrowser(context, page) {
	const tab = await context.newPage();
	tab.on('pageerror', (error) => problems.push(`${page}: ${error.message}`));
	try {
		await tab.goto(URL + page);
		await tab.waitForLoadState('networkidle');
		await tab.click('header button[aria-haspopup="dialog"]', { timeout: 5000 });
		await tab.waitForSelector('dialog[open]', { timeout: 5000 });
	} catch (error) {
		problems.push(`${page}: the menu does not open (${String(error).split('\n')[0]})`);
	} finally {
		await tab.close();
	}
}

let browser;
try {
	const cookie = await app.loginAsManager();
	const all = [...pages(), '/person/1'];
	for (const page of all) await check(page, cookie);
	await check('/', '');

	browser = await openBrowser();
	if (browser) {
		const context = await browser.newContext();
		const [name, value] = cookie.split('=');
		await context.addCookies([{ name, value, url: URL }]);
		const queue = [...all];
		await Promise.all(
			Array.from({ length: 4 }, async () => {
				for (let page = queue.shift(); page; page = queue.shift()) await checkInBrowser(context, page);
			})
		);
	}
	console.log(problems.length > 0 ? `❌ ${problems.join('\n❌ ')}` : `✅ ${all.length} pages work`);
} catch (error) {
	problems.push(String(error));
	console.error('❌', error);
} finally {
	await browser?.close();
	app.stop();
}
process.exit(problems.length > 0 ? 1 : 0);
