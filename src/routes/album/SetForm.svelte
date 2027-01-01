<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { base } from '$app/paths';
	import { MAX_SET_PHOTOS, MAX_SET_TEXT, MAX_SET_TITLE } from '$lib/feed';
	import { compressPhoto, photoDate } from '$lib/photo';
	import { localDateString } from '$lib/seasonRules';
	import type { PhotoSet } from '$lib/server/photoSets';
	import { L } from '$lib/stores/locale.svelte';
	import Images from '@lucide/svelte/icons/images';
	import X from '@lucide/svelte/icons/x';

	type Item = { file: File; clientId: string };

	let dialog: HTMLDialogElement;
	/** Null: a new one. It gets an id as soon as the server made it, so trying again continues with the same set. */
	let setId = $state<number | null>(null);
	let isNew = $state(true);
	/** False: a set of somebody else, to which you can only add photos */
	let editable = $state(true);
	let room = $state(MAX_SET_PHOTOS);
	let title = $state('');
	let text = $state('');
	let takenOn = $state('');
	let dateChosen = false;
	let saved = '';

	let items = $state.raw<Item[]>([]);
	let busy = $state(false);
	let done = $state(0);
	let total = $state(0);
	let unreadable = $state(0);
	let error = $state('');

	const fields = () => JSON.stringify({ title: title.trim(), text: text.trim(), takenOn });
	const photos = (n: number) => L(`${n} ${n === 1 ? 'foto' : 'foto’s'}`, `${n} ${n === 1 ? 'photo' : 'photos'}`);

	export function open(set?: PhotoSet) {
		setId = set?.id ?? null;
		isNew = !set;
		editable = set?.editable ?? true;
		room = MAX_SET_PHOTOS - (set?.photos.length ?? 0);
		title = set?.title ?? '';
		text = set?.text ?? '';
		takenOn = set?.takenOn ?? localDateString();
		dateChosen = !!set;
		saved = set ? fields() : '';
		items = [];
		done = total = unreadable = 0;
		error = '';
		dialog.showModal();
	}

	async function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const files = [...(event.currentTarget.files ?? [])];
		event.currentTarget.value = '';
		error = items.length + files.length > room ? L(`Er passen nog ${photos(room)} bij. De rest is niet gekozen.`, `There is room for ${photos(room)}. The rest was not picked.`) : '';
		items = [...items, ...files.map((file) => ({ file, clientId: crypto.randomUUID() }))].slice(0, room);
		if (dateChosen || files.length === 0) return;
		const date = await photoDate(files[0]);
		if (date && !dateChosen) takenOn = date;
	}

	async function post(url: string, body: object): Promise<Response> {
		return fetch(`${base}/api/album/sets${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
	}

	/** What went wrong stays in the list, to try again. */
	async function sendPhotos() {
		const queue = [...items];
		const left: Item[] = [];
		total = queue.length;
		done = 0;
		async function worker() {
			for (let item = queue.shift(); item; item = queue.shift()) {
				let photo: string;
				try {
					photo = await compressPhoto(item.file);
				} catch {
					unreadable++;
					continue;
				}
				const send = () => post(`/${setId}/photo`, { photo, clientId: item!.clientId }).then((r) => r.ok).catch(() => false);
				if ((await send()) || (await new Promise((r) => setTimeout(r, 1500)).then(send))) done++;
				else left.push(item);
			}
		}
		// Two at a time: one is being sent while the other is made smaller
		await Promise.all([worker(), worker()]);
		items = left;
	}

	async function save() {
		busy = true;
		error = '';
		unreadable = 0;
		// Otherwise the phone stops halfway when the screen goes dark
		const lock = await navigator.wakeLock?.request('screen').catch(() => null);
		try {
			if (editable && fields() !== saved) {
				const res = await post(setId === null ? '' : `/${setId}`, { title, text, takenOn });
				if (!res.ok) throw new Error();
				setId = (await res.json()).id;
				saved = fields();
			}
			await sendPhotos();
			await invalidateAll();
			if (items.length > 0) error = L(`${photos(items.length)} niet verstuurd. Controleer je internet en probeer het opnieuw.`, `${photos(items.length)} not sent. Check your internet and try again.`);
			else if (unreadable > 0) error = L(`${photos(unreadable)} kon je telefoon niet lezen. De rest staat in het album.`, `Your phone could not read ${photos(unreadable)}. The rest is in the album.`);
			else dialog.close();
		} catch {
			error = L('Opslaan is niet gelukt. Controleer je internet en probeer het opnieuw.', 'Saving failed. Check your internet and try again.');
		} finally {
			busy = false;
			void lock?.release().catch(() => {});
			if (error) void tick().then(() => dialog.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' }));
		}
	}

	async function remove() {
		if (!confirm(L('Alle foto’s van dit moment verwijderen, ook die van anderen? Dit kun je niet terugdraaien.', 'Delete all photos of this moment, also those from others? You cannot undo this.'))) return;
		busy = true;
		const res = await fetch(`${base}/api/album/sets/${setId}`, { method: 'DELETE' }).catch(() => null);
		busy = false;
		if (!res?.ok) return void (error = L('Verwijderen is niet gelukt. Probeer het opnieuw.', 'Deleting failed. Try again.'));
		await invalidateAll();
		dialog.close();
	}
</script>

<svelte:window onbeforeunload={(e) => busy && e.preventDefault()} />

<dialog bind:this={dialog} oncancel={(e) => busy && e.preventDefault()} aria-labelledby="set-form" class="sheet safe-area-bottom">
	<form onsubmit={(e) => (e.preventDefault(), void save())} class="space-y-4">
		<div class="flex items-start justify-between gap-3">
			<h2 id="set-form" class="text-xl font-extrabold">{isNew ? L('Foto’s van een moment', 'Photos of a moment') : editable ? L('Moment wijzigen', 'Edit moment') : L(`Foto’s bij ${title}`, `Photos for ${title}`)}</h2>
			<button type="button" disabled={busy} onclick={() => dialog.close()} aria-label={L('Sluiten', 'Close')} class="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center"><X size={24} aria-hidden="true" /></button>
		</div>

		<fieldset disabled={busy} class="space-y-4">
			<label class="btn {items.length > 0 ? 'btn-quiet' : 'btn-solid'} pick w-full">
				<Images size={22} aria-hidden="true" />
				{items.length > 0 ? L(`${photos(items.length)} gekozen. Meer kiezen`, `${photos(items.length)} picked. Pick more`) : L('Kies foto’s', 'Pick photos')}
				<input type="file" accept="image/*" multiple class="sr-only" onchange={pick} />
			</label>
			{#if editable}
				<label class="block font-semibold">{L('Titel', 'Title')}
					<input bind:value={title} required maxlength={MAX_SET_TITLE} placeholder={L('Oud en nieuw', 'New Year’s Eve')} class="field mt-1 font-normal" />
				</label>
				<label class="block font-semibold">{L('Datum', 'Date')}
					<input type="date" bind:value={takenOn} required oninput={() => (dateChosen = true)} class="field mt-1 font-normal" />
				</label>
				<label class="block font-semibold">{L('Tekst', 'Text')} <span class="font-normal text-gray-600">{L('(hoeft niet)', '(optional)')}</span>
					<textarea bind:value={text} rows="3" maxlength={MAX_SET_TEXT} placeholder={L('Waar waren jullie en wat gebeurde er?', 'Where were you and what happened?')} class="field mt-1 font-normal"></textarea>
				</label>
			{/if}
		</fieldset>

		{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}
		{#if busy && total > 0}
			<div role="status">
				<p class="font-semibold">{L(`${done} van de ${total} foto’s verstuurd`, `${done} of ${total} photos sent`)}</p>
				<progress value={done + unreadable} max={total} class="mt-1 w-full"></progress>
				<p class="text-sm text-gray-600">{L('Houd de app open tot alles klaar is.', 'Keep the app open until everything is done.')}</p>
			</div>
		{/if}
		<button type="submit" disabled={busy || ((isNew && setId === null) || !editable ? items.length === 0 : false)} class="btn btn-solid w-full">
			{busy ? L('Bezig…', 'Busy…') : items.length > 0 ? (error ? L('Probeer opnieuw', 'Try again') : L(`${photos(items.length)} toevoegen`, `Add ${photos(items.length)}`)) : L('Opslaan', 'Save')}
		</button>
		{#if !isNew && editable}<button type="button" disabled={busy} onclick={remove} class="btn btn-danger w-full">{L('Dit moment verwijderen', 'Delete this moment')}</button>{/if}
	</form>
</dialog>

<style>
	.sheet {
		width: min(32rem, 100vw);
		max-width: none;
		max-height: 92dvh;
		margin: auto auto 0;
		padding: 1.25rem;
		overflow-y: auto;
		border-radius: 1rem 1rem 0 0;
		background: var(--color-surface);
		color: inherit;
	}
	.sheet::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
	.pick {
		position: relative;
		min-height: 3.5rem;
		cursor: pointer;
	}
	.pick:focus-within {
		outline: 3px solid var(--color-gold);
		outline-offset: 2px;
	}
	progress {
		height: 0.6rem;
		accent-color: var(--color-solid);
	}
	@media (min-width: 640px) {
		.sheet {
			margin: auto;
			border-radius: 1rem;
		}
	}
</style>
