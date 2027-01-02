<script lang="ts">
	import { isSporting } from '#lib/metrics.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { getDateLocale, L } from '#lib/stores/locale.svelte.ts';
	import type { PageData } from './$types';
	import AvatarEditor from '#lib/components/AvatarEditor.svelte';
	import GoalField from '#lib/components/GoalField.svelte';
	import { callApi } from '#lib/api.ts';
	import { formatDay } from '#lib/dates.ts';

	let { data }: { data: PageData } = $props();

	type Person = PageData['people'][number];
	type Activity = PageData['activity'][number];

	const active = $derived(data.people.filter((p) => p.is_active));
	const inactive = $derived(data.people.filter((p) => !p.is_active));
	const sporting = $derived(data.metrics.find((m) => m.is_active && isSporting(m.name)));
	const goalOf = (personId: number) =>
		data.goals.find((g) => g.person_id === personId && g.metric_id === sporting?.id)?.target ?? null;
	const hasPin = (personId: number) => data.personIdsWithPin.includes(personId);

	const withoutPin = $derived(active.filter((p) => !hasPin(p.id)).map((p) => p.name));
	// Without a PIN they cannot switch it on either
	const withoutPush = $derived(active.filter((p) => hasPin(p.id) && !data.personIdsWithPush.includes(p.id)).map((p) => p.name));
	const withoutGoal = $derived(sporting && data.season ? active.filter((p) => goalOf(p.id) === null).map((p) => p.name) : []);
	const list = (names: string[]) => new Intl.ListFormat(getDateLocale()).format(names);
	const deadline = $derived(
		data.goalDeadline
			? new Intl.DateTimeFormat(getDateLocale(), { day: 'numeric', month: 'long' }).format(new Date(`${data.goalDeadline}T12:00:00`))
			: null
	);

	let busy = $state(false);
	let error = $state<{ personId: number | 'new'; text: string } | null>(null);
	let editing = $state<{ id: number; name: string; emoji: string } | null>(null);
	let created = $state({ name: '', emoji: '' });
	/** Shown once, right after creating */
	let newPin = $state<{ personId: number; pin: string } | null>(null);

	function nameTaken(name: string, exceptId?: number): boolean {
		return data.people.some((p) => p.id !== exceptId && p.name.toLowerCase() === name.trim().toLowerCase());
	}
	const takenText = (name: string) => L(`Er is al iemand die ${name.trim()} heet. Kies een andere naam.`, `Someone is already called ${name.trim()}. Choose another name.`);
	const failedText = () => L('Opslaan is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Saving failed. Check your internet and try again.');

	async function addPerson(event: SubmitEvent) {
		event.preventDefault();
		const name = created.name.trim();
		error = null;
		if (!name) return;
		if (nameTaken(name)) return void (error = { personId: 'new', text: takenText(name) });
		busy = true;
		const { ok } = await callApi('people', 'POST', { name, emoji: created.emoji.trim() || undefined });
		if (ok) {
			created = { name: '', emoji: '' };
			await refreshAll();
		} else error = { personId: 'new', text: failedText() };
		busy = false;
	}

	async function updatePerson(person: Person, change: { name?: string; emoji?: string; isActive?: boolean }) {
		const name = (change.name ?? person.name).trim();
		error = null;
		if (!name) return void (error = { personId: person.id, text: L('Vul een naam in.', 'Enter a name.') });
		if (nameTaken(name, person.id)) return void (error = { personId: person.id, text: takenText(name) });
		busy = true;
		const { ok } = await callApi('people', 'PUT', {
			id: person.id,
			name,
			emoji: change.emoji?.trim() || person.emoji,
			isActive: change.isActive ?? !!person.is_active
		});
		if (ok) {
			editing = null;
			await refreshAll();
		} else error = { personId: person.id, text: failedText() };
		busy = false;
	}

	async function changePin(person: Person, action: 'create' | 'remove') {
		if (hasPin(person.id)) {
			const question =
				action === 'create'
					? L(`${person.name} krijgt een nieuwe PIN. De oude werkt dan niet meer en ${person.name} moet opnieuw inloggen. Doorgaan?`, `${person.name} gets a new PIN. The old one stops working and ${person.name} has to log in again. Continue?`)
					: L(`De PIN van ${person.name} weghalen? ${person.name} kan dan niet meer zelf loggen.`, `Remove ${person.name}'s PIN? ${person.name} can then no longer log entries.`);
			if (!confirm(question)) return;
		}
		busy = true;
		error = null;
		newPin = null;
		const { ok, body } = await callApi<{ pin: string }>('people/pin', action === 'create' ? 'POST' : 'DELETE', { personId: person.id });
		if (ok && action === 'create') newPin = { personId: person.id, pin: body!.pin };
		if (ok) {
			editing = null;
			await refreshAll();
		} else {
			error = {
				personId: person.id,
				text: L('De PIN is niet gewijzigd. Controleer je internet en probeer het opnieuw.', 'The PIN was not changed. Check your internet and try again.')
			};
		}
		busy = false;
	}

	async function changeManager(person: Person, isManager: boolean) {
		const self = person.id === page.data.me?.personId;
		const question = isManager
			? L(`${person.name} beheerder maken? ${person.name} ziet dan alle notities en statistieken, en kan logs, mensen en seizoenen wijzigen.`, `Make ${person.name} a manager? ${person.name} then sees all notes and statistics, and can change entries, people and seasons.`)
			: self
				? L('Stoppen als beheerder? Alleen een andere beheerder of de reserve-PIN kan je weer beheerder maken.', 'Stop being a manager? Only another manager or the reserve PIN can make you one again.')
				: L(`${person.name} is dan geen beheerder meer, maar doet nog wel mee. Doorgaan?`, `${person.name} is then no longer a manager, but still takes part. Continue?`);
		if (!confirm(question)) return;
		busy = true;
		error = null;
		const { ok } = await callApi('people/manager', 'POST', { personId: person.id, isManager });
		if (ok && self && !isManager) return void (location.href = resolve(''));
		if (ok) {
			editing = null;
			await refreshAll();
		} else error = { personId: person.id, text: failedText() };
		busy = false;
	}

	// Two quiet weeks is a good moment to ask how somebody is doing
	const isQuiet = (days: number | null) => days !== null && days >= 14;

	function lastLog({ lastEntry, daysSince, streak }: Activity): string {
		if (!lastEntry) return L('Nog niets gelogd', 'Nothing logged yet');
		if (daysSince === null) {
			const date = formatDay(new Date(`${lastEntry}T12:00:00`), getDateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
			return L(`Laatste log: ${date}`, `Last entry: ${date}`);
		}
		const when =
			daysSince === 0
				? L('Vandaag nog gelogd', 'Logged today')
				: daysSince === 1
					? L('Gisteren nog gelogd', 'Logged yesterday')
					: L(`Al ${daysSince} dagen niets gelogd`, `Nothing logged for ${daysSince} days`);
		return streak > 1 ? when + L(`, ${streak} dagen op rij`, `, ${streak} days in a row`) : when;
	}

	function deactivate(person: Person) {
		if (confirm(L(`${person.name} op niet actief zetten? De logs blijven bewaard, maar ${person.name} verdwijnt uit de stand.`, `Make ${person.name} inactive? The entries are kept, but ${person.name} disappears from the stats.`))) {
			void updatePerson(person, { isActive: false });
		}
	}

	function pinMessage(person: Person, pin: string): string {
		const needsGoal = sporting && data.season && !data.goalsLocked && goalOf(person.id) === null;
		const url = `${page.url.origin}${resolve('')}`;
		return [
			L(`Hoi ${person.name}! Vanaf nu log je zelf je sport en taart in Recap.`, `Hi ${person.name}! From now on you log your own workouts and cake in Recap.`),
			'',
			url,
			L(`Jouw PIN: ${pin}`, `Your PIN: ${pin}`),
			...(needsGoal
				? [
						'',
						deadline
							? L(`Kies meteen je sportdoel voor ${data.season!.year}. Aanpassen kan tot en met ${deadline}, daarna staat het vast.`, `Choose your sporting goal for ${data.season!.year} right away. You can change it up to and including ${deadline}, after that it is final.`)
							: L(`Kies meteen je sportdoel voor ${data.season!.year}.`, `Choose your sporting goal for ${data.season!.year} right away.`)
					]
				: [])
		].join('\n');
	}
</script>

<section class="card p-4 sm:p-5">
	<h2 class="text-lg font-bold">{L('Wie doen er mee', 'Who takes part')}</h2>

	<div class="mt-2 space-y-1 text-sm text-gray-700">
		<p>{L('Met een eigen PIN kiest iemand zelf een sportdoel en logt zelf. Iedereen ziet elkaars foto’s in de feed en het album.', 'With their own PIN people choose their sporting goal and log their own entries. Everybody sees each other’s photos in the feed and the album.')}</p>
		{#if data.season && sporting && deadline}
			<p>
				{data.goalsLocked
					? L(`De sportdoelen voor ${data.season.year} staan vast sinds ${deadline}. Een ontbrekend doel kun je nog één keer invullen.`, `The sporting goals for ${data.season.year} have been final since ${deadline}. A missing goal can still be set once.`)
					: L(`Sportdoelen voor ${data.season.year} kunnen nog veranderen tot en met ${deadline}.`, `Sporting goals for ${data.season.year} can change up to and including ${deadline}.`)}
			</p>
		{/if}
	</div>

	{#if withoutPin.length > 0 || withoutGoal.length > 0}
		<dl class="mt-3 rounded-lg bg-danger-50 text-danger-800 px-3 py-2.5 text-sm space-y-1">
			{#if withoutPin.length > 0}
				<div><dt class="inline font-bold">{L('Nog geen PIN:', 'No PIN yet:')}</dt> <dd class="inline">{withoutPin.length === active.length ? L('niemand heeft er een', 'nobody has one') : list(withoutPin)}</dd></div>
			{/if}
			{#if withoutGoal.length > 0}
				<div><dt class="inline font-bold">{L('Nog geen sportdoel:', 'No sporting goal yet:')}</dt> <dd class="inline">{withoutGoal.length === active.length ? L('niemand heeft er een', 'nobody has one') : list(withoutGoal)}</dd></div>
			{/if}
		</dl>
	{/if}

	{#if withoutPush.length > 0}
		<p class="mt-3 text-sm text-gray-700">
			<strong>{L('Krijgt geen melding als iemand sport:', 'Not notified when someone works out:')}</strong> {list(withoutPush)}.
			{L('Dat kan alleen op hun eigen telefoon aan, bij Loggen of Feed. Op een iPhone moet Recap eerst op het beginscherm staan.', 'Only they can turn it on, on their own phone, under Log or Feed. On an iPhone Recap has to be on the home screen first.')}
		</p>
	{/if}

	{#if sporting && data.season && active.length > 0}
		<p class="mt-4 text-right text-xs text-gray-600" aria-hidden="true">{L(`Sportdoel ${data.season.year}`, `Sporting goal ${data.season.year}`)}</p>
	{/if}
	<ul class="divide-y">
		{#each active as person (person.id)}
			<li class="py-3">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<span class="text-2xl"><Avatar name={person.name} emoji={person.emoji} /></span>
					<div class="flex-1 min-w-0">
						<h3 class="flex flex-wrap items-center gap-x-2">
							<a href={resolve(`person/${person.id}`)} class="min-w-0 truncate py-1 font-bold underline-offset-4 hover:underline">{person.name}</a>
							{#if person.is_manager}<span class="rounded bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">{L('Beheerder', 'Manager')}</span>{/if}
						</h3>
						{#if !hasPin(person.id)}<p class="text-sm text-danger-600 font-medium">{L('Geen PIN', 'No PIN')}</p>{/if}
						{#each data.activity.filter((a) => a.personId === person.id) as activity}
							<p class="text-sm {isQuiet(activity.daysSince) ? 'text-danger-600 font-medium' : 'text-gray-600'}">{lastLog(activity)}</p>
						{/each}
					</div>
					{#if sporting && data.season}
						<GoalField
							personId={person.id}
							personName={person.name}
							metricId={sporting.id}
							metricLabel={L('Sportdoel', 'Sporting goal')}
							target={goalOf(person.id)}
							locked={data.goalsLocked}
						/>
					{/if}
				</div>

				{#if newPin?.personId === person.id}
					<div role="status" class="mt-3 rounded-lg bg-brand-50 p-4 space-y-3">
						<div>
							<p class="text-sm">{L(`PIN van ${person.name}`, `PIN for ${person.name}`)}</p>
							<p class="score text-4xl mt-1 select-all" style="letter-spacing: 0.08em">{newPin.pin}</p>
						</div>
						<p class="text-sm text-gray-700">
							{L('Verstuur hem nu. Je ziet deze code maar één keer.', 'Send it now. You see this code only once.')}
						</p>
						<div class="flex flex-wrap gap-2">
							<a href="https://wa.me/?text={encodeURIComponent(pinMessage(person, newPin.pin))}" target="_blank" rel="noopener noreferrer" class="btn btn-solid">
								{L('Verstuur via WhatsApp', 'Send via WhatsApp')}
							</a>
							<ShareButton text={pinMessage(person, newPin.pin)} variant="copy" />
						</div>
					</div>
				{/if}

				{#if editing?.id === person.id}
					<form
						class="mt-3 space-y-3"
						onsubmit={(e) => {
							e.preventDefault();
							if (editing) void updatePerson(person, { name: editing.name, emoji: editing.emoji });
						}}
					>
						<AvatarEditor {person} />
						<div class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
							<label class="text-sm font-medium">
								Emoji
								<input bind:value={editing.emoji} maxlength="12" class="field mt-1 text-center text-xl h-11" />
							</label>
							<label class="text-sm font-medium">
								{L('Naam', 'Name')}
								<input bind:value={editing.name} maxlength="40" required class="field mt-1" />
							</label>
						</div>
						<div class="flex flex-wrap gap-2">
							<button type="submit" disabled={busy} class="btn btn-solid">{L('Opslaan', 'Save')}</button>
							<button type="button" onclick={() => (editing = null)} class="btn btn-quiet">{L('Annuleren', 'Cancel')}</button>
						</div>
						<div class="border-t pt-3">
							{#if !hasPin(person.id) && !person.is_manager}
								<p class="text-sm text-gray-700">{L('Beheerder worden kan zodra er een eigen PIN is.', 'Becoming a manager is possible once there is a PIN.')}</p>
							{:else}
								<button type="button" disabled={busy} onclick={() => changeManager(person, !person.is_manager)} class="btn {person.is_manager ? 'btn-danger' : 'btn-quiet'}">
									{person.is_manager ? L('Geen beheerder meer', 'No longer a manager') : L('Beheerder maken', 'Make manager')}
								</button>
							{/if}
						</div>
						<div class="flex flex-wrap gap-2 border-t pt-3">
							{#if hasPin(person.id)}
								<button type="button" disabled={busy} onclick={() => changePin(person, 'remove')} class="btn btn-danger">{L('PIN weghalen', 'Remove PIN')}</button>
							{/if}
							<button type="button" disabled={busy} onclick={() => deactivate(person)} class="btn btn-danger">{L('Niet meer actief', 'Make inactive')}</button>
						</div>
					</form>
				{:else}
					<div class="mt-2 flex gap-2">
						<button
							type="button"
							disabled={busy}
							onclick={() => changePin(person, 'create')}
							aria-label={hasPin(person.id) ? L(`Nieuwe PIN voor ${person.name}`, `New PIN for ${person.name}`) : L(`PIN maken voor ${person.name}`, `Create PIN for ${person.name}`)}
							class="btn {hasPin(person.id) ? 'btn-quiet' : 'btn-solid'}"
						>
							{hasPin(person.id) ? L('Nieuwe PIN', 'New PIN') : L('PIN maken', 'Create PIN')}
						</button>
						<button
							type="button"
							onclick={() => (editing = { id: person.id, name: person.name, emoji: person.emoji })}
							aria-label={L(`${person.name} bewerken`, `Edit ${person.name}`)}
							class="btn btn-quiet"
						>
							{L('Bewerken', 'Edit')}
						</button>
					</div>
				{/if}
				{#if error?.personId === person.id}<p role="alert" class="mt-2 text-sm text-danger-600">{error.text}</p>{/if}
			</li>
		{/each}
	</ul>

	{#if inactive.length > 0}
		<h3 class="mt-4 font-bold">{L('Niet actief', 'Inactive')}</h3>
		<ul class="divide-y">
			{#each inactive as person (person.id)}
				<li class="py-2 flex flex-wrap items-center gap-3">
					<span class="text-xl" aria-hidden="true">{person.emoji}</span>
					<span class="flex-1 min-w-0 truncate text-gray-600">{person.name}</span>
					<button type="button" disabled={busy} onclick={() => updatePerson(person, { isActive: true })} class="btn btn-quiet" aria-label={L(`${person.name} weer actief maken`, `Make ${person.name} active again`)}>
						{L('Weer actief maken', 'Make active')}
					</button>
					{#if error?.personId === person.id}<p role="alert" class="basis-full text-sm text-danger-600">{error.text}</p>{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<form onsubmit={addPerson} class="mt-2 border-t pt-4">
		<h3 class="font-bold">{L('Iemand toevoegen', 'Add someone')}</h3>
		<div class="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] items-end gap-2">
			<label class="text-sm font-medium">
				Emoji
				<input bind:value={created.emoji} maxlength="12" placeholder="🙂" class="field mt-1 text-center text-xl h-11" />
			</label>
			<label class="text-sm font-medium">
				{L('Naam', 'Name')}
				<input bind:value={created.name} maxlength="40" required class="field mt-1" />
			</label>
			<button type="submit" disabled={busy || !created.name.trim()} class="btn btn-solid max-sm:col-span-2">{L('Toevoegen', 'Add')}</button>
		</div>
		{#if error?.personId === 'new'}<p role="alert" class="mt-2 text-sm text-danger-600">{error.text}</p>{/if}
	</form>
</section>
