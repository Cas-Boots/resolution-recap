<script lang="ts">
	import type { PageData } from './$types';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { L } from '#lib/stores/locale.svelte.ts';
	import InviteCard from './InviteCard.svelte';
	import PeopleCard from './PeopleCard.svelte';
	import ReservePinCard from './ReservePinCard.svelte';

	let { data }: { data: PageData } = $props();
</script>

<PageHeader title={L('Mensen', 'People')} subtitle={L('Wie doet er mee, met welk doel, en wie is er beheerder?', 'Who takes part, with what goal, and who is a manager?')} />

<div class="space-y-6">
	<PeopleCard {data} />
	<InviteCard {data} />
	<ReservePinCard />
</div>
