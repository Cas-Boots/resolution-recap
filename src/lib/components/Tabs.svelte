<script lang="ts" generics="T extends string">
	interface Props {
		tabs: { id: T; label: string }[];
		active: T;
		onselect: (id: T) => void;
		label: string;
	}

	let { tabs, active, onselect, label }: Props = $props();
	let list: HTMLElement | undefined = $state();

	// Keep the open tab in view: on a phone the row is wider than the screen
	$effect(() => {
		const button = list?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
		if (!list || !button) return;
		list.scrollLeft = button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2;
	});

	function onkeydown(event: KeyboardEvent) {
		const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (!step) return;
		event.preventDefault();
		const next = tabs[(tabs.findIndex((t) => t.id === active) + step + tabs.length) % tabs.length];
		onselect(next.id);
		list?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
	}
</script>

<div
	bind:this={list}
	role="tablist"
	aria-label={label}
	tabindex="-1"
	{onkeydown}
	class="tabs scrollbar-hide relative -mx-4 px-4 flex gap-1 overflow-x-auto border-b-2 border-gray-300 print:hidden"
>
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			role="tab"
			data-tab={tab.id}
			aria-selected={tab.id === active}
			tabindex={tab.id === active ? 0 : -1}
			onclick={() => onselect(tab.id)}
			class="shrink-0 min-h-11 px-3 -mb-0.5 border-b-4 whitespace-nowrap {tab.id === active
				? 'border-brand-600 text-gray-900 font-bold'
				: 'border-transparent text-gray-600 font-medium hover:text-gray-900'}"
		>
			{tab.label}
		</button>
	{/each}
</div>

<style>
	.tabs [role='tab']:focus-visible {
		outline-offset: -3px;
		box-shadow: none;
	}
</style>
