import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Without this every icon and helper is a file of its own, and a page needs dozens of them.
 * Only for the browser: on the server it mixes up what the pages export, and the build fails.
 */
function fewerFiles(): Plugin {
	let forServer = false;
	return {
		name: 'fewer-files',
		configResolved: (config) => {
			forServer = Boolean(config.build.ssr);
		},
		outputOptions: (options) => (forServer ? options : { ...options, experimentalMinChunkSize: 10_000 })
	};
}

export default defineConfig({
	plugins: [tailwindcss(), sveltekit(), fewerFiles()],
	// Dutch time, like the server
	test: { include: ['src/**/*.test.ts'], env: { TZ: 'Europe/Amsterdam' } }
});
