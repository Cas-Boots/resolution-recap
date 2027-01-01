// The database gives every metric this emoji unless someone picked another one
const DEFAULT_EMOJI = '📊';

const EMOJI_BY_NAME: Record<string, string> = {
	sporting: '🏃',
	'cakes eaten': '🍰',
	reading: '📚',
	meditating: '🧘',
	meditation: '🧘',
	journaling: '📝',
	cooking: '👨‍🍳',
	learning: '🎓',
	exercise: '💪',
	walking: '🚶',
	sleeping: '😴',
	water: '💧',
	'healthy eating': '🥗',
	'no alcohol': '🚫🍺',
	'no smoking': '🚫🚬',
	gratitude: '🙏',
	creative: '🎨',
	social: '👫',
	outdoors: '🌳',
	music: '🎵',
	writing: '✍️'
};

/** Emoji for a metric: the one chosen in Settings, otherwise one that fits its name. */
export function metricEmoji(name: string, chosen?: string | null): string {
	if (chosen && chosen !== DEFAULT_EMOJI) return chosen;
	return EMOJI_BY_NAME[name.toLowerCase()] ?? DEFAULT_EMOJI;
}

/** Cake has its own colour, so sport and cake stay apart at a glance. */
export function isCake(name: string): boolean {
	return name.toLowerCase() === 'cakes eaten';
}

/** The metric everything turns on: it has goals, photos, a standing and a forecast. */
export function isSporting(name: string | undefined): boolean {
	return name?.toLowerCase() === 'sporting';
}

/** Sport is the main event, so it comes before the other metrics. */
export function sportFirst<T extends { name: string }>(metrics: T[]): T[] {
	return [...metrics].sort((a, b) => Number(isSporting(b.name)) - Number(isSporting(a.name)) || a.name.localeCompare(b.name));
}
