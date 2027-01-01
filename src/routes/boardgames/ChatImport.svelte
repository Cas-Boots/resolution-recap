<script lang="ts">
	import { L } from '#lib/stores/locale.svelte.ts';
	import { readChatFile } from '#lib/whatsapp.ts';

	/** Gets the text of the chat. Gives a message when there is nothing in it. */
	let { onread }: { onread: (text: string) => string | null } = $props();

	let text = $state('');
	let error = $state('');

	function read(chat: string) {
		error = onread(chat) ?? '';
		if (!error) text = '';
	}

	async function readFile(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		try {
			read(await readChatFile(file));
		} catch {
			error = L('Dit bestand kan ik niet lezen. Kies de .txt of .zip die WhatsApp maakt.', 'This file can’t be read. Choose the .txt or .zip that WhatsApp makes.');
		}
		input.value = ''; // the same file can be chosen again
	}
</script>

<details>
	<summary class="inline-flex min-h-11 items-center text-sm text-gray-600 underline underline-offset-4">{L('Inlezen uit WhatsApp', 'Read from WhatsApp')}</summary>
	<div class="card mt-2 space-y-3 p-4 sm:p-5">
		<label class="block font-semibold">
			{L('Plak een of meer berichten', 'Paste one or more messages')}
			<textarea bind:value={text} rows="4" class="field mt-2 font-normal"></textarea>
		</label>
		<div class="flex flex-wrap gap-2">
			<button type="button" class="btn btn-solid flex-1" disabled={!text.trim()} onclick={() => read(text)}>{L('Berichten lezen', 'Read messages')}</button>
			<label class="btn btn-quiet flex-1 cursor-pointer focus-within:outline-3 focus-within:outline-gold">
				{L('Chatbestand kiezen', 'Choose chat file')}
				<input type="file" accept=".txt,.zip,text/plain,application/zip" onchange={readFile} class="sr-only" />
			</label>
		</div>
		{#if error}<p role="alert" class="font-medium text-danger-700">{error}</p>{/if}
		<p class="text-sm text-gray-600">
			{L(
				'Het bestand maak je in WhatsApp met Chat exporteren, zonder media. Je controleert elke ronde voordat die wordt opgeslagen. De berichten blijven op je telefoon.',
				'Make the file in WhatsApp with Export chat, without media. You check every round before it is saved. The messages stay on your phone.'
			)}
		</p>
	</div>
</details>
