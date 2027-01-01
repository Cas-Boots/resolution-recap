import { canonicalSportTag, findSport } from './sports';

/*
 * One 3D picture per sport, all our own: modelled and rendered by scripts/icons (see CLAUDE.md).
 * Show them with <ActivityIcon />. The emoji in sports.ts are only for plain text: notifications and labels on photos.
 */
const files = import.meta.glob<string>('./sport-icons/*.webp', { eager: true, query: '?url', import: 'default' });
const ICONS: Record<string, string> = Object.fromEntries(
	Object.entries(files).map(([path, url]) => [path.slice('./sport-icons/'.length, -'.webp'.length), url])
);

/** Metrics and sports added by the group have an emoji; these have a picture that goes with it. */
const BY_EMOJI: Record<string, string> = {
	'🏅': 'other',
	'💪': 'strength',
	'🏃': 'running',
	'🚶': 'walking',
	'🧘': 'yoga',
	'🤸': 'gymnastics',
	'🚴': 'cycling',
	'🏊': 'swimming',
	'🌊': 'waves',
	'⛰️': 'mountains',
	'❄️': 'snow',
	'🏐': 'volleyball',
	'🎯': 'target',
	'🥋': 'martial-arts',
	'🐎': 'horse',
	'🛹': 'skateboarding',
	// For the metrics
	'🍰': 'cake',
	'🎂': 'cake'
};

export function emojiIcon(emoji: string): string | undefined {
	return ICONS[BY_EMOJI[emoji]];
}

/** For the cake sticker on a photo */
export const cakeIcon = ICONS.cake;

/** The URL of the picture, or the emoji when the admin chose one without a picture. */
export function sportIcon(tag: string): { src: string } | { emoji: string } {
	const value = canonicalSportTag(tag);
	const sport = findSport(value);
	const src = sport?.group === 'Added' ? emojiIcon(sport.emoji) : (ICONS[value] ?? ICONS.other);
	return src ? { src } : { emoji: sport!.emoji };
}
