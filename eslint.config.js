import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';
import svelteConfig from './svelte.config.js';

/** Finds mistakes, not style: what it reports is worth fixing. */
export default ts.config(
	{ ignores: ['build/', '.svelte-kit/', 'node_modules/', 'backups/', 'data/'] },
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// TypeScript does this, and knows the types of the browser and of Svelte
			'no-undef': 'off',
			// A name that starts with _ is left out on purpose
			'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
			// Links are made with {base}, see CLAUDE.md
			'svelte/no-navigation-without-resolve': 'off',
			// Most of our lists never change order; those that do have a key
			'svelte/require-each-key': 'off',
			// Also reports maps and dates that are on purpose not reactive
			'svelte/prefer-svelte-reactivity': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: { parserOptions: { parser: ts.parser, extraFileExtensions: ['.svelte'], svelteConfig } }
	}
);
