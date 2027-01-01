import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// Dutch time, like the server
	test: { include: ['src/**/*.test.ts'], env: { TZ: 'Europe/Amsterdam' } }
});
