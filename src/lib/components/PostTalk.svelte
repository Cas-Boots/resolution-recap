<script lang="ts">
	// Under a photo somebody logged: what people say about it, who saw it, and the votes
	import { page } from '$app/state';
	import { VOTES_NEEDED } from '#lib/feed.ts';
	import { L } from '#lib/stores/locale.svelte.ts';
	import Eye from '@lucide/svelte/icons/eye';
	import type { Post } from '#lib/server/posts.ts';
	import PhotoTalk from './PhotoTalk.svelte';

	interface Props {
		post: Post;
		/** null with the reserve PIN: that is nobody in the group, so it cannot react */
		personId: number | null;
		/** In the full-screen viewer, on black */
		dark?: boolean;
	}
	let { post, personId, dark = false }: Props = $props();

	const isManager = $derived(!!page.data.me?.isManager);
	const against = $derived(post.votes.some((v) => v.person_id === personId));
	const voters = $derived(post.votes.map((v) => v.name).join(', '));
</script>

<div class="space-y-2">
	{#if !post.shared}
		<p>{L('Alleen beheerders zien deze foto, dus reageren kan hier niet.', 'Only managers see this photo, so you cannot comment on it.')}</p>
	{:else if post.seenBy}
		<p class="flex items-start gap-2"><Eye size={18} aria-hidden="true" class="mt-0.5 shrink-0" />{post.seenBy.length ? L('Gezien door ', 'Seen by ') + post.seenBy.join(', ') : L('Nog niet bekeken', 'Not seen yet')}</p>
	{/if}
	<PhotoTalk path="feed/{post.id}" reactions={post.reactions} replies={post.replies} own={post.own} name={post.person.name} personId={post.shared ? personId : null} {dark}>
		{#snippet status(call)}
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
		{/snippet}
		{#snippet actions(call)}
			{#if post.votable && !post.overruled}
				<button type="button" class="vote" onclick={() => call('vote', 'POST', { against: !against })}>{against ? L('Trek je stem in', 'Take back your vote') : L('Vind je dat dit niet telt? Stem tegen', 'Think this should not count? Vote against')}</button>
			{/if}
		{/snippet}
	</PhotoTalk>
</div>

<style>
	.vote {
		min-height: 2.75rem;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 4px;
	}
</style>
