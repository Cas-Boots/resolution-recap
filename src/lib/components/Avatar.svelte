<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	interface Props {
		name: string;
		emoji?: string | null;
		/** Any CSS length; by default a little larger than the text around it */
		size?: string;
	}

	let { name, emoji, size = '1.5em' }: Props = $props();

	// By name, because the history knows people by name only. The name is always shown next to it.
	const photo = $derived<string | undefined>(page.data.avatars?.[name]);
	let failed = $state<string | null>(null);
</script>

{#if photo && failed !== photo}<img src={resolve(`api/avatar/${photo}`)} alt="" onerror={() => (failed = photo)} style="width: {size}; height: {size}" class="inline-block shrink-0 rounded-full object-cover align-middle" />{:else}<span aria-hidden="true">{emoji || '👤'}</span>{/if}
