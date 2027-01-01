import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// Without this every icon and helper is a file of its own, and a page needs dozens of them
	build: { rollupOptions: { output: { experimentalMinChunkSize: 10_000 } } },
	// Dutch time, like the server
	test: { include: ['src/**/*.test.ts'], env: { TZ: 'Europe/Amsterdam' } }
});
