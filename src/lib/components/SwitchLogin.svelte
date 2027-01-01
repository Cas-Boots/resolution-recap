<script lang="ts">
	import { switchLogin, type Login } from '$lib/logins';
	import { L } from '$lib/stores/locale.svelte';
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';

	/** One button for every other login of this device */
	let { logins, class: classes }: { logins: Login[]; class: string } = $props();

	let busy = $state(false);

	function label(login: Login): string {
		if (login.role === 'participant') return L(`Naar ${login.name ?? 'jezelf'}`, `To ${login.name ?? 'yourself'}`);
		return login.role === 'tracker' ? L('Naar tracker', 'To tracker') : L('Naar beheer', 'To admin');
	}

	async function go(login: Login) {
		busy = true;
		const result = await switchLogin(login.role);
		if (result === 'ok') return;
		busy = false;
		alert(
			result === 'refused'
				? L('Deze login werkt niet meer. Log opnieuw in met de PIN.', 'This login no longer works. Log in again with the PIN.')
				: L('Wisselen is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Switching failed. Check your internet and try again.')
		);
	}
</script>

{#each logins as login (login.role)}
	<button type="button" disabled={busy} onclick={() => go(login)} class={classes}>
		<ArrowLeftRight size={20} aria-hidden="true" />
		<span>{label(login)}</span>
	</button>
{/each}
