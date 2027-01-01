<script lang="ts">
	import type { PageData } from './$types';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import { callMessages, teaserMessage, type Section } from './messages';

	let { data }: { data: PageData } = $props();

	const messages = $derived.by(() => {
		if (!data.season) return [];
		const { year } = data.season;
		return [
			...data.teasers.map((teaser) => teaserMessage(teaser, data.finished, year)),
			...callMessages(data.finished, year, new Date().getDay(), data.teasers.some((teaser) => teaser.kind === 'today'))
		];
	});

	const sections = $derived(
		([
			['now', L('Nu aan de hand', 'Happening now')],
			['milestone', L('Mijlpalen', 'Milestones')],
			['race', L('De strijd', 'The race')],
			['call', L('Oproepen', 'Calls to the group')]
		] as [Section, string][])
			.map(([id, title]) => ({ id, title, messages: messages.filter((m) => m.section === id) }))
			.filter((section) => section.messages.length > 0)
	);
</script>

<PageHeader
	title="Teasers"
	subtitle={L('Berichten voor de groepsapp die niet verklappen wie het is.', 'Messages for the group chat that do not give away who it is.')}
/>

{#if !data.season}
	<p class="card p-5">{L('Er is nog geen seizoen. De beheerder kan er een aanmaken.', 'There is no season yet. A manager can create one.')}</p>
{:else}
	<div class="space-y-6">
		{#each sections as section (section.id)}
			<section class="card p-4 sm:p-5">
				<h2 class="text-lg font-bold">{section.title}</h2>
				<ul class="divide-y">
					{#each section.messages as { text } (text)}
						{const [title, body] = $derived(text.split('\n'))}
						<li class="py-4 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-3">
							<p class="flex-1">
								<strong class="block">{title.replaceAll('*', '')}</strong>
								<span class="text-gray-700">{body}</span>
							</p>
							<ShareButton {text} />
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{/if}
