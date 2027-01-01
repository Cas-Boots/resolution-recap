<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import { L } from '$lib/stores/locale.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';

	const text = $derived.by(() => {
		if (page.status === 404)
			return {
				title: L('Deze pagina bestaat niet', 'This page does not exist'),
				body: L('De link klopt niet of de pagina is verplaatst.', 'The link is wrong or the page has moved.')
			};
		if (page.status === 401 || page.status === 403)
			return {
				title: L('Hier kun je niet bij', 'You cannot open this page'),
				body: L('Log in met een PIN die toegang heeft tot deze pagina.', 'Log in with a PIN that has access to this page.')
			};
		return {
			title: L('De pagina kon niet laden', 'The page could not load'),
			body: L('Je gegevens zijn niet aangepast. Laad de pagina opnieuw.', 'Your data was not changed. Reload the page.')
		};
	});
</script>

<PageHeader title={text.title} subtitle={text.body} seasonMenu={false} />

<div class="flex flex-wrap gap-3">
	<a href="{base}/" data-sveltekit-reload class="btn btn-solid">{L('Naar home', 'Go to home')}</a>
	{#if page.status >= 500}
		<button type="button" onclick={() => location.reload()} class="btn btn-quiet">{L('Opnieuw laden', 'Reload')}</button>
	{/if}
</div>
{#if page.error?.message && page.status >= 500}
	<p class="mt-6 text-sm text-gray-500">{page.error.message}</p>
{/if}
