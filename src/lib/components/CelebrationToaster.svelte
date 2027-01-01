<script lang="ts">
	import { celebrations, removeCelebration } from '#lib/stores/celebrations.svelte.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import X from '@lucide/svelte/icons/x';
</script>

<div class="fixed top-4 inset-x-4 sm:left-auto z-[100] sm:w-96 space-y-2 pointer-events-none" role="status" aria-live="polite">
	{#each celebrations as toast (toast.id)}
		<div class="toast pointer-events-auto flex items-center gap-3 rounded-lg p-3 bg-gold text-gold-ink">
			<span class="text-3xl leading-none">{toast.emoji}</span>
			<div class="flex-1 min-w-0">
				<p class="font-extrabold">{toast.title}</p>
				<p class="break-words">{toast.message}</p>
			</div>
			<button type="button" onclick={() => removeCelebration(toast.id)} class="min-w-11 min-h-11 grid place-items-center" aria-label={L('Sluiten', 'Close')}>
				<X size={20} />
			</button>
		</div>
	{/each}
</div>

<style>
	.toast {
		box-shadow: 0 6px 24px rgb(5 20 14 / 0.3);
		animation: drop 0.3s ease-out;
	}
	@keyframes drop {
		from {
			transform: translateY(-150%);
		}
	}
</style>
