import type { AchievementDef } from '#lib/server/db/index.ts';
import { getLocale, L } from '#lib/stores/locale.svelte.ts';

/** Dutch texts for ACHIEVEMENTS in src/lib/server/db, by key */
const NL: Record<string, { name: string; description: string }> = {
	first_entry: { name: 'Eerste stap', description: 'Log voor het eerst iets' },
	entries_10: { name: 'Op gang', description: 'Log 10 keer' },
	entries_25: { name: 'Kwart van de honderd', description: 'Log 25 keer' },
	entries_50: { name: 'Halverwege de honderd', description: 'Log 50 keer' },
	entries_100: { name: 'Club van 100', description: 'Log 100 keer' },
	entries_200: { name: 'Dubbele honderd', description: 'Log 200 keer' },
	streak_3d: { name: 'Hattrick', description: 'Log 3 dagen achter elkaar' },
	streak_7d: { name: 'Volle week', description: 'Log 7 dagen achter elkaar' },
	streak_14d: { name: 'Twee weken strijd', description: 'Log 14 dagen achter elkaar' },
	streak_30d: { name: 'Baas van de maand', description: 'Log 30 dagen achter elkaar' },
	weekly_4: { name: 'Vaste prik', description: 'Log 4 weken op rij' },
	weekly_8: { name: 'Twee maanden raak', description: 'Log 8 weken op rij' },
	weekly_12: { name: 'Kwartaalkampioen', description: 'Log 12 weken op rij' },
	early_bird: { name: 'Vroege vogel', description: 'Log iets in januari' },
	consistency_king: { name: 'Nooit een maand gemist', description: 'Log elke maand iets' },
	weekend_warrior: { name: 'Weekendheld', description: 'Log vooral in het weekend' },
	goal_crusher: { name: 'Doel verpletterd', description: 'Ga 50% over een doel heen' },
	perfectionist: { name: 'Perfectionist', description: 'Haal een doel precies' },
	all_rounder: { name: 'Van alles wat', description: 'Log alles wat we bijhouden' }
};

export function achievementText(achievement: Pick<AchievementDef, 'key' | 'name' | 'description'>): { name: string; description: string } {
	return (getLocale() === 'nl' && NL[achievement.key]) || { name: achievement.name, description: achievement.description };
}

export function rarityText(rarity: AchievementDef['rarity']): string {
	return {
		common: L('Gewoon', 'Common'),
		rare: L('Zeldzaam', 'Rare'),
		epic: L('Episch', 'Epic'),
		legendary: L('Legendarisch', 'Legendary')
	}[rarity];
}
