import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

/**
 * Without this every icon is a file of its own, and a page needs dozens of them.
 * Only for code that does not use SvelteKit: that has to start first, and does not when its files are mixed
 * with ours. Then pages look fine but no button works; scripts/smoke.mjs checks that.
 */
const fewerFiles = {
	groups: [{ name: 'shared', test: /node_modules[\\/](@lucide|svelte|esm-env|clsx)[\\/]/, minShareCount: 2, entriesAware: true, entriesAwareMergeThreshold: 4_000 }]
};

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter(),
			// app.html does that, as it also tells when a new version is ready
			serviceWorker: { register: false },
			compilerOptions: {
				// Pages use what the server sent as the first value of their own $state (an open tab, a form).
				// With $derived that would start again after every refresh
				warningFilter: (warning) => warning.code !== 'state_referenced_locally'
			},
			// No inlineStyleThreshold: it mixes up style sheets when the files for the browser are put together
			// in another way than those for the server, as fewerFiles does
			paths: {
				base: process.env.BASE_PATH ? (process.env.BASE_PATH as `/${string}`) : '',
				// Links are the same on the server and in the browser, so the menu knows which page is open
				relative: false
			}
		})
	],
	// Only for the browser
	environments: { client: { build: { rolldownOptions: { output: { codeSplitting: fewerFiles } } } } },
	// Dutch time, like the server
	test: { include: ['src/**/*.test.ts'], env: { TZ: 'Europe/Amsterdam' } }
});
