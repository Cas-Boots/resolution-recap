<script lang="ts">
	interface Props {
		icon: string;
		title: string;
		value: string;
		sub?: string;
		severity?: 'good' | 'warning' | 'neutral';
	}

	let { icon, title, value, sub, severity = 'neutral' }: Props = $props();

	const borderColor = $derived(
		severity === 'good'
			? 'border-brand-500'
			: severity === 'warning'
				? 'border-gold-400'
				: 'border-gray-300 '
	);

	const valueColor = $derived(
		severity === 'good'
			? 'text-brand-600 '
			: severity === 'warning'
				? 'text-gold-600 '
				: 'text-gray-800 '
	);
</script>

<div
	class="bg-surface rounded-xl border-l-4 p-4 transition-colors duration-200 {borderColor}"
>
	<div class="flex items-center gap-2 mb-2">
		<span class="text-base">{icon}</span>
		<span class="text-xs font-medium text-gray-500 "
			>{title}</span
		>
	</div>
	<div class="text-2xl font-bold {valueColor}">{value}</div>
	{#if sub}
		<div class="text-xs text-gray-500 mt-1">{sub}</div>
	{/if}
</div>
