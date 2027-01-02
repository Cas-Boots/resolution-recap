/**
 * Screenshots of pages of the built app, as a phone shows them, with a group that has been logging for weeks.
 *
 *     node .claude/skills/screenshot/scripts/screenshot.mjs [--dark] [--wide] [--en] [--full] [--out folder] stand log 'person/2'
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import Database from 'better-sqlite3';
import { openChrome, startApp } from '../../../../scripts/app.mjs';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		dark: { type: 'boolean' },
		wide: { type: 'boolean' },
		en: { type: 'boolean' },
		full: { type: 'boolean' },
		out: { type: 'string', default: path.join(tmpdir(), 'recap-screenshots') }
	}
});
const pages = positionals.length > 0 ? positionals : ['log'];
const SPORTS = ['running', 'gym', 'padel', 'cycling', 'yoga', 'swimming'];
const DAYS = 45;

/** The same every time, so that two screenshots can be compared */
function fill(dbPath, photos) {
	const db = new Database(dbPath);
	const season = db.prepare('SELECT id, year FROM seasons WHERE is_active = 1').get();
	const people = db.prepare('SELECT id FROM people WHERE is_active = 1').pluck().all();
	const [sport, cake] = db.prepare('SELECT id FROM metrics ORDER BY id').pluck().all();
	const entry = db.prepare(`INSERT INTO entries (season_id, person_id, metric_id, entry_date, tags, photo, caption, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
	const goal = db.prepare('INSERT INTO goals (season_id, person_id, metric_id, target) VALUES (?, ?, ?, ?)');
	const today = new Date();
	db.transaction(() => {
		people.forEach((person, p) => {
			goal.run(season.id, person, sport, 80 + p * 25);
			goal.run(season.id, person, cake, 20 + p * 5);
			for (let ago = DAYS; ago >= 0; ago--) {
				const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago, 9 + p);
				if (day.getFullYear() !== season.year || day > today) continue;
				const date = day.toLocaleDateString('sv-SE');
				const at = day.toISOString().slice(0, 19).replace('T', ' ');
				const photo = photos[(ago + p) % photos.length];
				if ((ago * 7 + p * 3) % 10 < 3 + (p % 4)) entry.run(season.id, person, sport, date, SPORTS[(ago + p * 2) % SPORTS.length], photo, ago % 3 === 0 ? 'Lekker bezig' : null, at);
				if ((ago * 3 + p) % 13 === 0) entry.run(season.id, person, cake, date, null, photo, null, at);
			}
		});
	})();
	db.close();
}

async function makePhotos(browser, folder) {
	mkdirSync(folder, { recursive: true });
	const tab = await browser.newPage({ viewport: { width: 900, height: 1200 } });
	const names = [];
	for (const [i, hue] of [20, 95, 150, 210, 280, 340].entries()) {
		await tab.setContent(`<body style="margin:0;height:100vh;background:linear-gradient(160deg,hsl(${hue} 60% 70%),hsl(${hue + 40} 50% 35%))">`);
		names.push(`00000000-0000-4000-8000-00000000000${i}.jpg`);
		writeFileSync(path.join(folder, names[i]), await tab.screenshot({ type: 'jpeg', quality: 70 }));
	}
	await tab.close();
	return names;
}

const app = startApp(4198, { quiet: true });
let browser;
let failed = false;
try {
	browser = await openChrome();
	const [name, value] = (await app.loginAsManager()).split('=');
	fill(app.dbPath, await makePhotos(browser, path.join(path.dirname(app.dbPath), 'photos')));
	const context = await browser.newContext({
		viewport: values.wide ? { width: 1280, height: 800 } : { width: 390, height: 844 },
		deviceScaleFactor: values.wide ? 1 : 2,
		isMobile: !values.wide,
		hasTouch: !values.wide,
		colorScheme: values.dark ? 'dark' : 'light',
		timezoneId: 'Europe/Amsterdam'
	});
	await context.addCookies([{ name, value, url: app.url }, ...(values.en ? [{ name: 'locale', value: 'en', url: app.url }] : [])]);
	mkdirSync(values.out, { recursive: true });
	for (const page of pages) {
		const tab = await context.newPage();
		tab.on('pageerror', (error) => {
			failed = true;
			console.error(`❌ ${page}: ${error.message}`);
		});
		const res = await tab.goto(`${app.url}/${page.replace(/^\//, '')}`, { waitUntil: 'networkidle' });
		if (!res?.ok()) {
			failed = true;
			console.error(`❌ ${page}: status ${res?.status()}`);
		}
		const file = path.join(values.out, `${page.replace(/^\//, '').replace(/[^\w-]+/g, '-') || 'home'}${values.dark ? '-dark' : ''}${values.wide ? '-wide' : ''}.png`);
		await tab.screenshot({ path: file, fullPage: values.full });
		console.log(file);
		await tab.close();
	}
} catch (error) {
	failed = true;
	console.error('❌', error);
} finally {
	await browser?.close();
	app.stop();
}
process.exit(failed ? 1 : 0);
