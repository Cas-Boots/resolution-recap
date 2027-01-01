<script lang="ts">
	import type { PageData } from './$types';
	import AddLogin from '$lib/components/AddLogin.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { L } from '$lib/stores/locale.svelte';
	import CountriesCard from './CountriesCard.svelte';
	import MetricsCard from './MetricsCard.svelte';
	import InviteCard from './InviteCard.svelte';
	import PhotoBackupCard from './PhotoBackupCard.svelte';
	import PeopleCard from './PeopleCard.svelte';

	let { data }: { data: PageData } = $props();
</script>

<PageHeader
	title={L('Instellingen', 'Settings')}
	subtitle={L('PIN’s, sportdoelen, landen en wat we bijhouden.', 'PINs, sporting goals, countries and what we track.')}
/>

<div class="space-y-6">
	<InviteCard {data} />
	<PeopleCard {data} />
	<AddLogin />
	{#if data.season}<CountriesCard {data} />{/if}
	<MetricsCard {data} />
	<PhotoBackupCard status={data.photoBackup} />
</div>
