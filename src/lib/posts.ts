import { resolve } from '$app/paths';
import type { Story } from '#lib/components/StoryViewer.svelte';
import { translateMetric } from '#lib/i18n.ts';
import { metricEmoji } from '#lib/metrics.ts';
import type { Post } from '#lib/server/posts.ts';
import { canonicalSportTag, findSport } from '#lib/sports.ts';
import { getLocale, getT, L } from '#lib/stores/locale.svelte.ts';

/** "🏋️ Sportschool" or "🍰 Taart gegeten" */
export function postTitle(post: Post): string {
	const sport = post.sport ? findSport(canonicalSportTag(post.sport)) : undefined;
	if (sport) return `${sport.emoji} ${getT().sports[sport.translationKey] ?? sport.englishLabel}`;
	return `${metricEmoji(post.metric.name, post.metric.emoji)} ${translateMetric(post.metric.name, getLocale(), post.metric.name_nl)}`;
}

/** One for every photo of the post */
export function postStories(post: Post, when: string): Story[] {
	const title = postTitle(post);
	return post.photos.map((photo, i) => {
		const number = post.photos.length > 1 ? ` (${i + 1} ${L('van', 'of')} ${post.photos.length})` : '';
		const src = resolve(`api/entries/${post.id}/photo?v=${photo}`);
		return {
			id: post.id,
			photo,
			person: post.person,
			what: title,
			when,
			src,
			small: `${src}&small`,
			alt: L(`Foto van ${post.person.name}: ${title}`, `Photo by ${post.person.name}: ${title}`) + number + (post.caption ? `. ${post.caption}` : '')
		};
	});
}
