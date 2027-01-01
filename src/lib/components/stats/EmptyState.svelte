<script lang="ts">
	import { resolve } from '$app/paths';
	import { L } from '#lib/stores/locale.svelte.ts';

	let { title, text, log = true }: { title: string; text: string; log?: boolean } = $props();
</script>

<div class="card px-4 py-8 sm:p-10">
	<h2 class="text-xl font-bold">{title}</h2>
	<p class="mt-1 max-w-prose text-gray-600">{text}</p>
	{#if log}<a href={resolve('add')} class="btn btn-solid mt-5">{L('Log iets', 'Log something')}</a>{/if}
</div>
