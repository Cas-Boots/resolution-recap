<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import type { PageData } from './$types';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import SportCard from './SportCard.svelte';

	let { data }: { data: PageData } = $props();

	const fresh = $derived(data.sports.filter((s) => s.status === 'new'));
	const approved = $derived(data.sports.filter((s) => s.status === 'approved'));
	let editing = $state<number | null>(null);
	let message = $state('');
</script>

<PageHeader
	title={L('Sporten', 'Sports')}
	subtitle={L('Sporten die iemand zelf heeft ingetypt. De logs tellen al mee.', 'Sports somebody typed in. Their entries already count.')}
	seasonMenu={false}
/>

<div class="space-y-6">
	<p role="status" class="empty:hidden rounded-lg bg-brand-50 px-3 py-2.5 font-medium text-brand-800">{message}</p>

	<section>
		<h2 class="mb-2 text-lg font-bold">{L('Te verwerken', 'To sort out')}</h2>
		{#if fresh.length === 0}
			<p class="card p-5 text-gray-700">{L('Er zijn geen nieuwe sporten. Typt iemand er een in bij het loggen, dan zie je die hier.', 'There are no new sports. When someone types one in while logging, it shows up here.')}</p>
		{/if}
		<div class="space-y-3">
			{#each fresh as sport (sport.id)}
				<SportCard {sport} ondone={(text) => (message = text)} />
			{/each}
		</div>
	</section>

	{#if approved.length > 0}
		<section>
			<h2 class="mb-2 text-lg font-bold">{L('Door jou toegevoegd', 'Added by you')}</h2>
			<ul class="card divide-y">
				{#each approved as sport (sport.id)}
					<li class="p-4">
						{#if editing === sport.id}
							<SportCard {sport} ondone={(text) => { message = text; editing = null; }} oncancel={() => (editing = null)} />
						{:else}
							<div class="flex items-center gap-3">
								<ActivityIcon sport={sport.value} size="2rem" />
								<div class="min-w-0 flex-1">
									<h3 class="truncate font-semibold">{sport.name}</h3>
									<p class="text-sm text-gray-600">{sport.count} {L(sport.count === 1 ? 'log' : 'logs', sport.count === 1 ? 'entry' : 'entries')}</p>
								</div>
								<button type="button" class="btn btn-quiet" aria-label={L(`${sport.name} wijzigen`, `Edit ${sport.name}`)} onclick={() => (editing = sport.id)}>{L('Wijzigen', 'Edit')}</button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
