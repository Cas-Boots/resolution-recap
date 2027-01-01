import type { Translations } from './i18n';

export interface SportEntry {
	value: string;
	/** Only for plain text, such as notifications; on the screen it is <ActivityIcon /> */
	emoji: string;
	group: string;
	translationKey: keyof Translations['sports'];
	englishLabel: string;
	/** Typed in by somebody and not yet looked at by the admin */
	pending?: boolean;
}

export const SPORTS: readonly SportEntry[] = [
	// Cardio
	{ value: 'running',       emoji: '🏃',  group: 'Cardio',        translationKey: 'running',      englishLabel: 'Running' },
	{ value: 'cycling',        emoji: '🚴',  group: 'Cardio',        translationKey: 'cycling',       englishLabel: 'Cycling' },
	{ value: 'mountain-biking', emoji: '🚵', group: 'Cardio',       translationKey: 'mountainBiking', englishLabel: 'Mountain Biking' },
	{ value: 'hiking',         emoji: '🥾',  group: 'Cardio',        translationKey: 'hiking',        englishLabel: 'Hiking' },
	{ value: 'kick-scooter',   emoji: '🛴',  group: 'Cardio',        translationKey: 'kickScooter',   englishLabel: 'Kick Scooter' },
	// Water
	{ value: 'swimming',      emoji: '🏊',  group: 'Water',         translationKey: 'swimming',     englishLabel: 'Swimming' },
	{ value: 'kayaking',      emoji: '🛶',  group: 'Water',         translationKey: 'kayaking',     englishLabel: 'Kayaking' },
	{ value: 'rafting',       emoji: '🚣',  group: 'Water',         translationKey: 'rafting',      englishLabel: 'Rafting' },
	{ value: 'canyoning',     emoji: '🏞️', group: 'Water',         translationKey: 'canyoning',    englishLabel: 'Canyoning' },
	{ value: 'rowing',        emoji: '🚣',  group: 'Water',         translationKey: 'rowing',       englishLabel: 'Rowing' },
	{ value: 'paddleboarding', emoji: '🏄', group: 'Water',         translationKey: 'paddleboarding', englishLabel: 'Paddleboarding' },
	// Gym & Fitness
	{ value: 'gym',           emoji: '🏋️', group: 'Gym & Fitness', translationKey: 'gym',          englishLabel: 'Gym' },
	{ value: 'hyrox',         emoji: '🏆',  group: 'Gym & Fitness', translationKey: 'hyrox',        englishLabel: 'Hyrox' },
	{ value: 'bootcamp',      emoji: '💪',  group: 'Gym & Fitness', translationKey: 'bootcamp',     englishLabel: 'Bootcamp' },
	{ value: 'physio',        emoji: '🧑‍⚕️', group: 'Gym & Fitness', translationKey: 'physio',       englishLabel: 'Physio' },
	// Mind & Body
	{ value: 'yoga',          emoji: '🧘',  group: 'Mind & Body',   translationKey: 'yoga',         englishLabel: 'Yoga' },
	{ value: 'pilates',       emoji: '🧘',  group: 'Mind & Body',   translationKey: 'pilates',      englishLabel: 'Pilates' },
	// Racket
	{ value: 'tennis',        emoji: '🎾',  group: 'Racket',        translationKey: 'tennis',       englishLabel: 'Tennis' },
	{ value: 'padel',         emoji: '🎾',  group: 'Racket',        translationKey: 'padel',        englishLabel: 'Padel' },
	{ value: 'badminton',     emoji: '🏸',  group: 'Racket',        translationKey: 'badminton',    englishLabel: 'Badminton' },
	{ value: 'squash',        emoji: '🎾',  group: 'Racket',        translationKey: 'squash',       englishLabel: 'Squash' },
	{ value: 'table-tennis',  emoji: '🏓',  group: 'Racket',        translationKey: 'tableTennis',  englishLabel: 'Table Tennis' },
	// Team
	{ value: 'football',      emoji: '⚽',  group: 'Team',          translationKey: 'football',     englishLabel: 'Football' },
	{ value: 'basketball',    emoji: '🏀',  group: 'Team',          translationKey: 'basketball',   englishLabel: 'Basketball' },
	{ value: 'hockey',        emoji: '🏑',  group: 'Team',          translationKey: 'hockey',       englishLabel: 'Hockey' },
	{ value: 'volleyball',    emoji: '🏐',  group: 'Team',          translationKey: 'volleyball',   englishLabel: 'Volleyball' },
	{ value: 'korfball',      emoji: '🏐',  group: 'Team',          translationKey: 'korfball',     englishLabel: 'Korfball' },
	// Climbing
	{ value: 'climbing',      emoji: '🧗',  group: 'Climbing',      translationKey: 'climbing',     englishLabel: 'Climbing' },
	{ value: 'bouldering',    emoji: '🧗',  group: 'Climbing',      translationKey: 'bouldering',   englishLabel: 'Bouldering' },
	// Winter
	{ value: 'skiing',        emoji: '⛷️', group: 'Winter',        translationKey: 'skiing',       englishLabel: 'Skiing' },
	{ value: 'indoor-skiing', emoji: '⛷️', group: 'Winter',        translationKey: 'indoorSkiing', englishLabel: 'Indoor Skiing (Treadmill)' },
	{ value: 'snowboarding',  emoji: '🏂',  group: 'Winter',        translationKey: 'snowboarding', englishLabel: 'Snowboarding' },
	{ value: 'ice-skating',   emoji: '⛸️', group: 'Winter',        translationKey: 'iceSkating',   englishLabel: 'Ice Skating' },
	{ value: 'road-skating',  emoji: '🛼',  group: 'Winter',        translationKey: 'roadSkating',  englishLabel: 'Road Skating' },
	{ value: 'sledding',      emoji: '🛷',  group: 'Winter',        translationKey: 'sledding',     englishLabel: 'Sledding' },
	// Combat
	{ value: 'boxing',        emoji: '🥊',  group: 'Combat',        translationKey: 'boxing',       englishLabel: 'Boxing' },
	{ value: 'martial-arts',  emoji: '🥋',  group: 'Combat',        translationKey: 'martialArts',  englishLabel: 'Martial Arts' },
	// Other
	{ value: 'golf',          emoji: '⛳',  group: 'Other',         translationKey: 'golf',         englishLabel: 'Golf' },
	{ value: 'dance',         emoji: '💃',  group: 'Other',         translationKey: 'dance',        englishLabel: 'Dance' },
	{ value: 'other',         emoji: '🏅',  group: 'Other',         translationKey: 'other',        englishLabel: 'Other' },
];

// Legacy aliases: old tag values → canonical SPORTS value
export const SPORT_ALIASES: Record<string, string> = {
	'skating':        'ice-skating',
	'inline-skating': 'road-skating',
	'skeeleren':      'road-skating',
	'soccer':         'football',
	'mountainbiking': 'mountain-biking',
	'steppen':        'kick-scooter',
};

// Tags that appear in historical data but are not selectable in forms
export const LEGACY_SPORT_DISPLAY: Record<string, { englishLabel: string }> = {
	'walking': { englishLabel: 'Walking' },
	'fitness': { englishLabel: 'Fitness' },
};

export function canonicalSportTag(raw: string): string {
	const cleaned = raw.trim().toLowerCase();
	return SPORT_ALIASES[cleaned] ?? cleaned;
}

/** A sport that is not in the list above, as stored in the database */
export interface CustomSport {
	value: string;
	name: string;
	emoji: string | null;
	status: 'new' | 'approved';
}

// Filled from the database: on the server at startup and after every change, in the browser by +layout.ts.
// Plain data instead of a store, because the server uses it too.
let customSports: SportEntry[] = [];

export function setCustomSports(list: CustomSport[]): void {
	customSports = list.map((s) => ({
		value: s.value,
		emoji: s.emoji || '🏅',
		group: 'Added',
		// There is no translation, so every label falls back to the name
		translationKey: `custom:${s.value}` as SportEntry['translationKey'],
		englishLabel: s.name,
		pending: s.status === 'new'
	}));
}

export function allSports(): SportEntry[] {
	return [...SPORTS, ...customSports];
}

export function findSport(value: string): SportEntry | undefined {
	return allSports().find(s => s.value === value);
}

/** True for sports everybody can choose. New ones first wait for the admin. */
export function isListedSport(value: string): boolean {
	const sport = findSport(value);
	return !!sport && !sport.pending;
}

/** A typed sport as a neat name, or null when it cannot be one. */
export function parseSportName(text: string): string | null {
	const name = text.trim().replace(/\s+/g, ' ');
	if (!/^[\p{L}\p{N}][\p{L}\p{N} '’&()+./-]{1,39}$/u.test(name) || !/\p{L}{2}/u.test(name)) return null;
	return name.charAt(0).toUpperCase() + name.slice(1);
}

const COMMON = ['gym', 'running', 'cycling', 'swimming', 'tennis', 'football', 'yoga', 'hiking'];
/** After this many days a log counts for half */
const HALF_LIFE = 30;

/** From this many logs on, we know what somebody does */
const KNOWN = 10;

/**
 * The sports somebody will most likely log now, for the tiles: at most 8, and only their own, so who never goes to
 * the gym does not see it. Only for who has hardly logged yet, sports of the group and common ones fill it up to 5.
 * Recent logs weigh more. Tested on all logs of 2026: the sport was the first tile 66% of the time, against 62%
 * for just counting. The day of the week did not help.
 */
export function favouriteSports(logs: { tag: string; date: string }[], today: string, group: string[] = []): string[] {
	const now = Date.parse(today);
	const weights = new Map<string, number>();
	let known = 0;
	for (const { tag, date } of logs) {
		const sport = canonicalSportTag(tag);
		if (sport === 'other' || !findSport(sport)) continue;
		known++;
		const age = Math.max(0, now - Date.parse(date)) / 86_400_000;
		weights.set(sport, (weights.get(sport) ?? 0) + 0.5 ** (age / HALF_LIFE));
	}
	const own = [...weights].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([sport]) => sport);
	if (known >= KNOWN) return own.slice(0, 8);
	return [...new Set([...own, ...group, ...COMMON])].slice(0, Math.min(8, Math.max(5, own.length)));
}

const GROUP_NL: Record<string, string> = {
	Added: 'Toegevoegd',
	Cardio: 'Cardio',
	Water: 'Water',
	'Gym & Fitness': 'Sportschool',
	'Mind & Body': 'Yoga en pilates',
	Racket: 'Racketsport',
	Team: 'Teamsport',
	Climbing: 'Klimmen',
	Winter: 'Winter en schaatsen',
	Combat: 'Vechtsport',
	Other: 'Overig'
};

/** Dutch name for a group label from groupedSports(). */
export function sportGroupNl(label: string): string {
	return GROUP_NL[label] ?? label;
}

export function groupedSports(): { label: string; sports: SportEntry[] }[] {
	const seen = new Map<string, SportEntry[]>();
	for (const sport of allSports()) {
		if (sport.pending) continue;
		if (!seen.has(sport.group)) seen.set(sport.group, []);
		seen.get(sport.group)!.push(sport);
	}
	return Array.from(seen.entries()).map(([label, sports]) => ({ label, sports }));
}
