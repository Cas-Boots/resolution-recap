<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { MAX_REPLY, REACTIONS, VOTES_NEEDED } from '$lib/feed';
	import { L } from '$lib/stores/locale.svelte';
	import Eye from '@lucide/svelte/icons/eye';
	import SendHorizontal from '@lucide/svelte/icons/send-horizontal';
	import X from '@lucide/svelte/icons/x';
	import type { Post } from '$lib/server/posts';

	interface Props {
		post: Post;
		/** null with the reserve PIN: that is nobody in the group, so it cannot react */
		personId: number | null;
		/** In the full-screen viewer, on black */
		dark?: boolean;
	}
	let { post, personId, dark = false }: Props = $props();

	const isManager = $derived(!!page.data.me?.isManager);
	let text = $state('');
	let busy = $state(false);
	let error = $state('');
	const mine = $derived(post.reactions.find((r) => r.person_id === personId)?.emoji);

	const against = $derived(post.votes.some((v) => v.person_id === personId));
	const voters = $derived(post.votes.map((v) => v.name).join(', '));

	async function call(path: string, method: 'POST' | 'DELETE', body: unknown): Promise<boolean> {
		error = '';
		const res = await fetch(`${base}/api/feed/${post.id}/${path}`, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body)
		}).catch(() => null);
		if (!res?.ok) error = L('Dat is niet verstuurd. Probeer het opnieuw.', 'That was not sent. Try again.');
		await invalidateAll();
		return !!res?.ok;
	}

	async function reply(event: SubmitEvent) {
		event.preventDefault();
		if (!text.trim() || busy) return;
		busy = true;
		if (await call('reply', 'POST', { text })) text = '';
		busy = false;
	}
</script>

<div class="space-y-2" class:dark-talk={dark}>
	{#if post.seenBy}
		<p class="flex items-start gap-2"><Eye size={18} aria-hidden="true" class="mt-0.5 shrink-0" />{post.seenBy.length ? L('Gezien door ', 'Seen by ') + post.seenBy.join(', ') : L('Nog niet bekeken', 'Not seen yet')}</p>
	{/if}
	{#if post.reactions.length > 0}
		<p class="flex flex-wrap gap-x-3">
			{#each post.reactions as r (r.person_id)}<span>{r.emoji} {r.name}</span>{/each}
		</p>
	{/if}
	{#if post.replies.length > 0}
		<ul class="replies">
			{#each post.replies as r (r.id)}
				<li class="flex items-start gap-1">
					<p class="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]"><strong>{r.name}</strong> {r.text}</p>
					{#if r.person_id === personId || isManager}
						<button type="button" onclick={() => call('reply', 'DELETE', { replyId: r.id })} aria-label={L(`Antwoord van ${r.name} verwijderen: ${r.text}`, `Delete reply by ${r.name}: ${r.text}`)} class="-my-1 grid h-11 w-11 shrink-0 place-items-center"><X size={16} aria-hidden="true" /></button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if post.votedOut}
		<p class="font-semibold {dark ? 'text-gold' : 'text-danger-700'}">{L('Telt niet mee. Tegen: ', 'Does not count. Against: ')}{voters}</p>
	{:else if post.overruled}
		<p>{L('De beheerder heeft beslist: dit telt mee.', 'A manager decided: this counts.')}</p>
	{:else if post.votes.length > 0}
		<p>{L(`${post.votes.length} van de ${VOTES_NEEDED} stemmen tegen: `, `${post.votes.length} of ${VOTES_NEEDED} votes against: `)}{voters}</p>
	{/if}
	{#if post.votable && isManager && (post.overruled || post.votes.length > 0)}
		<button type="button" class="vote" onclick={() => call('vote', 'POST', { overrule: !post.overruled })}>{post.overruled ? L('Laat de groep beslissen', 'Let the group decide') : L('Telt toch mee', 'Counts anyway')}</button>
	{/if}
	{#if error}<p role="alert" class="font-semibold {dark ? 'text-gold' : 'text-danger-700'}">{error}</p>{/if}
	{#if personId !== null}
		{#if !post.own}
			<div class="flex gap-2" role="group" aria-label={L(`Reageer op ${post.person.name}`, `React to ${post.person.name}`)}>
				{#each REACTIONS as emoji}
					<button type="button" aria-pressed={mine === emoji} onclick={() => call('reaction', 'POST', { emoji: mine === emoji ? null : emoji })} class="reaction">{emoji}</button>
				{/each}
			</div>
			{#if post.votable && !post.overruled}
				<button type="button" class="vote" onclick={() => call('vote', 'POST', { against: !against })}>{against ? L('Trek je stem in', 'Take back your vote') : L('Vind je dat dit niet telt? Stem tegen', 'Think this should not count? Vote against')}</button>
			{/if}
		{/if}
		<form onsubmit={reply} class="flex gap-2">
			<input
				type="text"
				bind:value={text}
				maxlength={MAX_REPLY}
				autocomplete="off"
				enterkeyhint="send"
				placeholder={post.own ? L('Zeg iets terug…', 'Say something back…') : L(`Zeg iets tegen ${post.person.name}…`, `Say something to ${post.person.name}…`)}
				aria-label={L(`Antwoord bij de foto van ${post.person.name}`, `Reply to ${post.person.name}’s photo`)}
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
	.vote {
		min-height: 2.75rem;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.reaction:active {
		transform: scale(0.94);
	}
	.reaction[aria-pressed='true'] {
		border-color: var(--color-solid);
		background: var(--color-brand-100);
	}
	.dark-talk .reaction,
	.dark-talk .field {
		border-color: rgb(255 255 255 / 0.35);
	}
	.dark-talk .reaction[aria-pressed='true'] {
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
	.dark-talk .replies {
		max-height: 7.5rem;
		overflow-y: auto;
	}
</style>
