<script lang="ts">
	import ActivityIcon from '#lib/components/ActivityIcon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { resolve } from '$app/paths';
	import ImageIcon from '@lucide/svelte/icons/image';
	import { getMedal } from '#lib/ranking.ts';
	import { isCake, metricEmoji } from '#lib/metrics.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import Tally from '#lib/components/Tally.svelte';
	import { metricLabel, times, type Metric, type RankRow } from './stats';
	import { shareRankingImage } from './shareImage';

	interface Props {
		metric: Metric;
		rows: RankRow[];
		/** "Eindstand 2026", "1 jan t/m 31 mrt" */
		caption: string;
		/** Small print under a name */
		detail?: (row: RankRow) => string;
	}

	let { metric, rows, caption, detail = () => '' }: Props = $props();

	const total = $derived(rows.reduce((sum, r) => sum + r.count, 0));
	const cake = $derived(isCake(metric.name));
	const title = $derived(metricLabel(metric));
	const top = $derived(rows.filter((r) => r.rank <= 3 && r.count > 0));
	const rest = $derived(rows.filter((r) => !top.includes(r)));

	const shareText = $derived(
		[
			`${metricEmoji(metric.name, metric.emoji)} *${title}*`,
			caption,
			'',
			...rows.filter((r) => r.count > 0).map((r) => `${getMedal(r.rank) || `${r.rank}.`} ${r.emoji} ${r.name}: ${r.count}`)
		].join('\n')
	);

	let shareError = $state('');
	let sharing = $state(false);

	async function shareImage() {
		sharing = true;
		shareError = '';
		try {
			await shareRankingImage({ title, caption, rows, cake });
		} catch (error) {
			if ((error as Error).name !== 'AbortError') {
				shareError = L('De afbeelding maken lukte niet. Deel de stand via WhatsApp.', 'Could not make the image. Share the ranking via WhatsApp instead.');
			}
		} finally {
			sharing = false;
		}
	}
</script>

<section class="card overflow-hidden" aria-labelledby="ranking-{metric.id}">
	<div class="flex items-baseline justify-between gap-3 px-4 pt-4 pb-3">
		<h2 id="ranking-{metric.id}" class="text-lg font-bold"><ActivityIcon {metric} /> {metricLabel(metric)}</h2>
		<p class="text-sm text-gray-600 whitespace-nowrap">{L(`samen ${times(total)}`, `${times(total)} in total`)}</p>
	</div>

	{#if total === 0}
		<p class="px-4 pb-5 text-gray-600">{L('Nog niemand gelogd.', 'Nobody has logged yet.')}</p>
	{:else}
		<ol>
			{#each top as row (row.id)}
				{const first = $derived(row.rank === 1)}
				<li class={first ? 'bg-gold text-gold-ink' : 'border-t'}>
					<a href={resolve(`person/${row.id}`)} class="block px-4 {first ? 'py-4' : 'py-3 hover:bg-gray-50'}">
						<span class="flex items-center gap-3">
							<span class="{first ? 'text-4xl' : 'text-2xl'} w-10 shrink-0 text-center leading-none">
								<span aria-hidden="true">{getMedal(row.rank)}</span><span class="sr-only">{row.rank}.</span>
							</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate {first ? 'text-2xl font-extrabold' : 'text-lg font-bold'}"><Avatar name={row.name} emoji={row.emoji} /> {row.name}</span>
							</span>
							<span class="score {first ? 'text-6xl' : 'text-4xl'}">{row.count}</span>
						</span>
						<Tally
							count={row.count}
							size={first ? 18 : row.count > 60 ? 13 : 16}
							class="mt-3 pl-[3.25rem] {first ? '' : cake ? 'text-berry-600' : 'text-brand-600'}"
						/>
						{#if detail(row)}<span class="mt-1.5 block pl-[3.25rem] text-sm {first ? '' : 'text-gray-600'}">{detail(row)}</span>{/if}
					</a>
				</li>
			{/each}
			{#each rest as row (row.id)}
				<li class="border-t">
					<a href={resolve(`person/${row.id}`)} class="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-gray-50">
						<span class="w-10 shrink-0 text-center font-bold text-gray-600">{row.count > 0 ? row.rank : ''}</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-semibold"><Avatar name={row.name} emoji={row.emoji} /> {row.name}</span>
							{#if row.count > 0 && detail(row)}<span class="block text-sm text-balance text-gray-600">{detail(row)}</span>{/if}
						</span>
						<span class="score text-2xl {row.count ? '' : 'text-gray-500'}">{row.count}</span>
					</a>
				</li>
			{/each}
		</ol>
		<div class="flex flex-wrap gap-2 border-t p-4 print:hidden">
			<ShareButton text={shareText} variant="whatsapp" />
			<button type="button" class="btn btn-quiet" onclick={shareImage} disabled={sharing}>
				<ImageIcon size={18} aria-hidden="true" />
				{L('Afbeelding', 'Image')}
			</button>
		</div>
		{#if shareError}<p role="alert" class="px-4 pb-4 text-sm text-danger-700">{shareError}</p>{/if}
	{/if}
</section>
