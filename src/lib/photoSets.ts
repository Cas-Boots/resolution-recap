import { resolve } from '$app/paths';
import type { Story } from '#lib/components/StoryViewer.svelte';
import type { PhotoSet } from '#lib/server/photoSets.ts';
import { L } from '#lib/stores/locale.svelte.ts';

/** One for every photo; `id` is the set */
export function setStories(set: PhotoSet, when: string): Story[] {
	return set.photos.map((photo, i) => {
		const src = resolve(`api/album/sets/${set.id}/photo?v=${photo.v}`);
		const person = photo.person ?? set.person ?? { name: 'Recap', emoji: '📸' };
		return { id: set.id, photo: photo.v, person, what: set.title, when, src, small: `${src}&small`, alt: L(`${set.title}, foto ${i + 1}`, `${set.title}, photo ${i + 1}`) };
	});
}
