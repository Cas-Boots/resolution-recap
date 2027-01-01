<script lang="ts">
	// What people say about a photo, in the feed or in a set: reactions, replies and a field to write one
	import type { Snippet } from 'svelte';
	import { callApi } from '#lib/api.ts';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { MAX_REPLY, MORE_REACTIONS, QUICK_REACTIONS } from '#lib/feed.ts';
	import type { FeedReply } from '#lib/server/db/index.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import SendHorizontal from '@lucide/svelte/icons/send-horizontal';
	import SmilePlus from '@lucide/svelte/icons/smile-plus';
	import X from '@lucide/svelte/icons/x';

	type Call = (path: string, method: 'POST' | 'DELETE', body: unknown) => Promise<boolean>;

	interface Props {
		/** Address of the photo in the API; `/reaction` and `/reply` come after it */
		path: string;
		reactions: { person_id: number; name: string; emoji: string }[];
		replies: FeedReply[];
		own: boolean;
		/** Who posted it; null when nobody knows */
		name: string | null;
		/** null with the reserve PIN: that is nobody in the group, so it cannot react */
		personId: number | null;
		/** In the full-screen viewer, on black */
		dark?: boolean;
		/** Below the replies */
		status?: Snippet<[Call]>;
		/** Below the buttons to react, for the photo of somebody else */
		actions?: Snippet<[Call]>;
	}
	let { path, reactions, replies, own, name, personId, dark = false, status, actions }: Props = $props();

	const isManager = $derived(!!page.data.me?.isManager);
	let text = $state('');
	let busy = $state(false);
	let error = $state('');
	const mine = $derived(reactions.find((r) => r.person_id === personId)?.emoji);
	/** All emoji are in view */
	let choosing = $state(false);
	const id = $props.id();
	/** Chosen from the longer list: shown on the button that opens it */
	const other = $derived(MORE_REACTIONS.find((emoji) => emoji === mine));

	function react(emoji: string) {
		choosing = false;
		void call('reaction', 'POST', { emoji: mine === emoji ? null : emoji });
	}

	const call: Call = async (action, method, body) => {
		error = '';
		const res = await callApi(`${path}/${action}`, method, body);
		if (!res.ok) error = L('Dat is niet verstuurd. Probeer het opnieuw.', 'That was not sent. Try again.');
		// Without a connection that would replace the page with an error
		if (res.status) await refreshAll();
		return res.ok;
	};

	async function reply(event: SubmitEvent) {
		event.preventDefault();
		if (!text.trim() || busy) return;
		busy = true;
		if (await call('reply', 'POST', { text })) text = '';
		busy = false;
	}
</script>

<div class={['space-y-2', { 'dark-talk': dark }]}>
	{#if reactions.length > 0}
		<p class="flex flex-wrap gap-x-3">
			{#each reactions as r (r.person_id)}<span>{r.emoji} {r.name}</span>{/each}
		</p>
	{/if}
	{#if replies.length > 0}
		<ul class="replies">
			{#each replies as r (r.id)}
				<li class="flex items-start gap-1">
					<p class="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]"><strong>{r.name}</strong> {r.text}</p>
					{#if r.person_id === personId || isManager}
						<button type="button" onclick={() => call('reply', 'DELETE', { replyId: r.id })} aria-label={L(`Antwoord van ${r.name} verwijderen: ${r.text}`, `Delete reply by ${r.name}: ${r.text}`)} class="-my-1 grid h-11 w-11 shrink-0 place-items-center"><X size={16} aria-hidden="true" /></button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{@render status?.(call)}
	{#if error}<p role="alert" class="font-semibold {dark ? 'text-gold' : 'text-danger-700'}">{error}</p>{/if}
	{#if personId !== null}
		<div class="flex gap-2" role="group" aria-label={name && !own ? L(`Reageer op ${name}`, `React to ${name}`) : L('Reageer op deze foto', 'React to this photo')}>
			{#each QUICK_REACTIONS as emoji}
				<button type="button" aria-pressed={mine === emoji} onclick={() => react(emoji)} class="reaction">{emoji}</button>
			{/each}
			<button type="button" aria-expanded={choosing} aria-controls={id} aria-label={other ? L(`Meer emoji’s, nu ${other}`, `More emoji, now ${other}`) : L('Meer emoji’s', 'More emoji')} onclick={() => (choosing = !choosing)} class={['reaction grid place-items-center', { chosen: other }]}>
				{#if other}{other}{:else}<SmilePlus size={22} aria-hidden="true" />{/if}
			</button>
		</div>
		{#if choosing}
			<div {id} class="more-emoji" role="group" aria-label={L('Meer emoji’s', 'More emoji')}>
				{#each MORE_REACTIONS as emoji}
					<button type="button" aria-pressed={mine === emoji} onclick={() => react(emoji)} class="reaction">{emoji}</button>
				{/each}
			</div>
		{/if}
		{#if !own}{@render actions?.(call)}{/if}
		<form onsubmit={reply} class="flex gap-2">
			<input
				type="text"
				bind:value={text}
				maxlength={MAX_REPLY}
				autocomplete="off"
				enterkeyhint="send"
				placeholder={own ? L('Schrijf een reactie…', 'Write a comment…') : name ? L(`Reageer op ${name}…`, `Comment to ${name}…`) : L('Schrijf een reactie…', 'Write a comment…')}
				aria-label={name ? L(`Reactie bij de foto van ${name}`, `Comment on ${name}’s photo`) : L('Reactie bij deze foto', 'Comment on this photo')}
				class="field min-w-0 flex-1"
			/>
			{#if text.trim()}
				<button type="submit" disabled={busy} aria-label={L('Versturen', 'Send')} class="btn btn-solid shrink-0 px-3"><SendHorizontal size={22} aria-hidden="true" /></button>
			{/if}
		</form>
	{/if}
</div>

<style>
	.reaction {
		flex: 1;
		min-height: 2.75rem;
		border: 2px solid var(--color-gray-200);
		border-radius: 0.75rem;
		font-size: 1.375rem;
		line-height: 1;
	}
	.more-emoji {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 0.5rem;
	}
	.more-emoji .reaction {
		border-color: transparent;
	}
	.reaction:active {
		transform: scale(0.94);
	}
	.reaction[aria-pressed='true'],
	.chosen {
		border-color: var(--color-solid);
		background: var(--color-brand-100);
	}
	.dark-talk .reaction,
	.dark-talk .field {
		border-color: rgb(255 255 255 / 0.35);
	}
	.dark-talk .more-emoji .reaction:not([aria-pressed='true']) {
		border-color: transparent;
	}
	.dark-talk .reaction[aria-pressed='true'],
	.dark-talk .chosen {
		border-color: var(--color-gold);
		background: rgb(255 255 255 / 0.2);
	}
	.dark-talk .field {
		background: transparent;
		color: #fff;
	}
	.dark-talk .field::placeholder {
		color: rgb(255 255 255 / 0.75);
	}
	/* The photo stays the main thing */
	.dark-talk .more-emoji {
		max-height: 11.5rem;
		overflow-y: auto;
	}
	.dark-talk .replies {
		max-height: 7.5rem;
		overflow-y: auto;
	}
</style>
