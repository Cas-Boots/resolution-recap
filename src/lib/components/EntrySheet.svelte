<script lang="ts" module>
	export interface OwnEntry {
		id: number;
		/** For the `v` in the URL of each photo */
		photos: string[];
		title: string;
		day: string;
	}
</script>

<script lang="ts">
	// Everything you can do with something you logged: add, replace and delete photos, or delete all of it
	import { tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { callApi } from '#lib/api.ts';
	import { MAX_PHOTOS } from '#lib/feed.ts';
	import { getT, L } from '#lib/stores/locale.svelte.ts';
	import PhotoButtons from './PhotoButtons.svelte';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';

	/** On its way to the server; stays here when that fails, to try again */
	type Upload = { key: number; photo: string; replaces?: string; failed: boolean };

	let dialog: HTMLDialogElement;
	let adder: PhotoButtons | undefined = $state();
	let replacer: PhotoButtons | undefined = $state();
	let entry = $state.raw<OwnEntry | null>(null);
	let photos = $state.raw<string[]>([]);
	let uploads = $state<Upload[]>([]);
	let busy = $state(false);
	let deleted = $state(false);
	let error = $state('');
	let nextKey = 0;

	const sending = $derived(uploads.some((u) => !u.failed));
	const locked = $derived(busy || sending);
	const room = $derived(MAX_PHOTOS - photos.length - uploads.length);
	const offline = () => L('Dat is niet gelukt. Controleer je internet en probeer het opnieuw.', 'That did not work. Check your internet and try again.');

	export function open(own: OwnEntry, camera = false) {
		entry = own;
		photos = own.photos;
		uploads = [];
		busy = deleted = false;
		error = '';
		dialog.showModal();
		if (camera) void tick().then(() => adder?.openCamera());
	}

	// One after the other, so they stay in the order in which they were picked
	let line: Promise<unknown> = Promise.resolve();
	function add(photo: string, replaces?: string) {
		const key = nextKey++;
		uploads.push({ key, photo, replaces, failed: false });
		line = line.then(() => send(key));
	}
	function retry(upload: Upload) {
		upload.failed = false;
		line = line.then(() => send(upload.key));
	}
	async function send(key: number) {
		const upload = uploads.find((u) => u.key === key);
		if (!upload || !entry) return;
		error = '';
		const { ok, body } = await callApi<{ photo: string }>(`entries/${entry.id}/photo`, 'POST', { photo: upload.photo });
		if (!ok || !body) {
			upload.failed = true;
			error = L('De foto is niet verstuurd. Controleer je internet en probeer het opnieuw.', 'The photo was not sent. Check your internet and try again.');
			return;
		}
		photos = [...photos, body.photo];
		if (upload.replaces) await takeOff(upload.replaces);
		uploads = uploads.filter((u) => u.key !== key);
		await refreshAll();
	}

	async function takeOff(photo: string): Promise<boolean> {
		const { ok } = await callApi(`entries/${entry!.id}/photo?v=${photo}`, 'DELETE');
		if (ok) photos = photos.filter((p) => p !== photo);
		else error = offline();
		return ok;
	}
	async function removePhoto(photo: string) {
		if (!confirm(L('Deze foto verwijderen?', 'Delete this photo?'))) return;
		busy = true;
		error = '';
		if (await takeOff(photo)) await refreshAll();
		busy = false;
	}

	/** No question first, because it can be undone right here */
	async function setDeleted(gone: boolean) {
		busy = true;
		error = '';
		const { ok } = await callApi('entries', 'DELETE', { id: entry!.id, action: gone ? undefined : 'undelete' });
		if (ok) {
			deleted = gone;
			await refreshAll();
		} else error = offline();
		busy = false;
	}
</script>

<dialog
	bind:this={dialog}
	oncancel={(e) => e.target === dialog && locked && e.preventDefault()}
	onclick={(e) => e.target === dialog && !locked && dialog.close()}
	aria-labelledby="entry-sheet"
	class="sheet"
>
	{#if entry}
		<div class="safe-area-bottom space-y-4 p-5">
			<div class="flex items-start justify-between gap-3">
				<h2 id="entry-sheet" class="min-w-0 text-xl font-extrabold">{entry.title}, {entry.day}</h2>
				<button type="button" disabled={locked} onclick={() => dialog.close()} aria-label={L('Sluiten', 'Close')} class="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center"><X size={24} aria-hidden="true" /></button>
			</div>

			{#if deleted}
				<p role="status">{L('Verwijderd, met de foto’s erbij. Was dat niet de bedoeling? Zet het dan nu terug.', 'Deleted, together with the photos. Did you not mean to? Then put it back now.')}</p>
				{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}
				<div class="flex gap-2">
					<button type="button" disabled={busy} onclick={() => setDeleted(false)} class="btn btn-quiet flex-1">{L('Ongedaan maken', 'Undo')}</button>
					<button type="button" disabled={busy} onclick={() => dialog.close()} class="btn btn-solid flex-1">{L('Klaar', 'Done')}</button>
				</div>
			{:else}
				{#if photos.length + uploads.length > 0}
					<ul class="grid grid-cols-3 gap-2">
						{#each photos as photo, i (photo)}
							<li class="photo">
								<a href={resolve(`api/entries/${entry.id}/photo?v=${photo}`)} target="_blank" rel="noopener"><img src={resolve(`api/entries/${entry.id}/photo?v=${photo}&small`)} alt={L(`Foto ${i + 1}`, `Photo ${i + 1}`)} width="360" height="360" /></a>
								{#if photos.length > 1}
									<button type="button" disabled={locked} onclick={() => removePhoto(photo)} aria-label={L(`Foto ${i + 1} verwijderen`, `Delete photo ${i + 1}`)}><span><Trash2 size={18} aria-hidden="true" /></span></button>
								{/if}
							</li>
						{/each}
						{#each uploads as upload (upload.key)}
							<li class="photo">
								<img src="data:image/jpeg;base64,{upload.photo}" alt="" class={{ 'opacity-50': !upload.failed }} />
								{#if upload.failed}
									<button type="button" class="again" onclick={() => retry(upload)}><RefreshCw size={22} aria-hidden="true" />{L('Opnieuw', 'Try again')}</button>
									<button type="button" onclick={() => (uploads = uploads.filter((u) => u !== upload))} aria-label={L('Niet versturen', 'Do not send')}><span><X size={18} aria-hidden="true" /></span></button>
								{:else}
									<p role="status">{L('Versturen…', 'Sending…')}</p>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}

				{#if room > 0}
					<div>
						<h3 class="mb-2 font-bold">{L('Foto toevoegen', 'Add a photo')}</h3>
						<PhotoButtons bind:this={adder} onphoto={(photo) => add(photo)} onfail={() => (error = getT().log.photoFailed)} max={room} />
					</div>
				{:else}
					<p class="text-gray-600">{L(`Meer dan ${MAX_PHOTOS} foto’s past niet. Verwijder er eerst een.`, `No more than ${MAX_PHOTOS} photos fit. Delete one first.`)}</p>
				{/if}

				<div class="space-y-2 border-t border-gray-200 pt-4">
					{#if photos.length === 1}
						<button type="button" disabled={locked} onclick={() => replacer?.openCamera()} class="btn btn-quiet w-full"><RefreshCw size={20} aria-hidden="true" /> {L('Deze foto vervangen', 'Replace this photo')}</button>
					{/if}
					<button type="button" disabled={locked} onclick={() => setDeleted(true)} class="btn btn-danger w-full"><Trash2 size={20} aria-hidden="true" /> {L('Hele log verwijderen', 'Delete the whole entry')}</button>
				</div>
				<PhotoButtons bind:this={replacer} onphoto={(photo) => add(photo, photos[0])} onfail={() => (error = getT().log.photoFailed)} hidden />
			{/if}
		</div>
	{/if}
</dialog>

<style>
	.sheet {
		width: min(32rem, 100vw);
		max-width: none;
		max-height: 92dvh;
		margin: auto auto 0;
		padding: 0;
		overflow-y: auto;
		border-radius: 1rem 1rem 0 0;
		background: var(--color-surface);
		color: inherit;
	}
	.sheet::backdrop {
		background: rgb(5 20 14 / 0.6);
	}
	.photo {
		position: relative;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 0.5rem;
		background: var(--color-gray-200);
	}
	.photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo p,
	.photo .again {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		width: auto;
		height: auto;
		font-weight: 700;
	}
	.photo .again {
		background: rgb(5 20 14 / 0.6);
		color: #fff;
	}
	.photo button {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
	}
	.photo button span {
		padding: 0.35rem;
		border-radius: 50%;
		background: rgb(5 20 14 / 0.75);
		color: #fff;
	}
	@media (min-width: 640px) {
		.sheet {
			margin: auto;
			border-radius: 1rem;
		}
	}
</style>
