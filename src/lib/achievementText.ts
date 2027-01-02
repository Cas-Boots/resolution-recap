import { findAchievement, GROUPS, type Rarity } from '#lib/achievements.ts';
import { getLocale, L } from '#lib/stores/locale.svelte.ts';

export const achievementName = (key: string) => findAchievement(key)?.[getLocale()][0] ?? '';
export const achievementDescription = (key: string) => findAchievement(key)?.[getLocale()][1] ?? '';

export function groupName(group: (typeof GROUPS)[number]): string {
	return {
		often: L('Vaak', 'Often'),
		goal: L('Je doel', 'Your goal'),
		rhythm: L('Ritme', 'Rhythm'),
		variety: L('Afwisseling', 'Variety'),
		together: L('Samen', 'Together'),
		cake: L('Taart', 'Cake')
	}[group];
}

export function rarityText(rarity: Rarity): string {
	return {
		common: L('Gewoon', 'Common'),
		rare: L('Zeldzaam', 'Rare'),
		epic: L('Episch', 'Epic'),
		legendary: L('Legendarisch', 'Legendary')
	}[rarity];
}
