// Board games: one game must never end up in the list under two names.

export const MAX_GAME_NAME = 60;
export const MAX_TIMES = 50;

/** Well-known games, so a new name is spelled right from the start. Other names for the same game follow after "|". */
const CATALOGUE = `
30 Seconds
5 Minute Dungeon
6 Nimmt!|Take 5|Take 6
7 Wonders|Seven Wonders
7 Wonders Duel|Seven Wonders Duel
Abalone
Agricola
Arkham Horror
Arnak|Lost Ruins of Arnak|De Verloren Ruïnes van Arnak
Ark Nova
Azul
Backgammon
Bang!
Bärenpark
Betrayal at House on the Hill
Blokus
Bohnanza|Boonanza
Brass: Birmingham
Camel Up
Carcassonne
Cards Against Humanity
Cascadia
Catan|Kolonisten van Catan|De Kolonisten van Catan|Settlers of Catan|The Settlers of Catan
Citadels|Machiavelli
Clank!
Cluedo|Clue
Codenames
Codenames Duet
Coup
Cranium
Dammen|Checkers
Decrypto
Dixit
Dobble|Spot It!
Dominion
Domino
Dune: Imperium
Everdell
Exit
Exploding Kittens
Flip 7
Galaxy Trucker
Ganzenbord|Game of the Goose
Gloomhaven
Great Western Trail
Halli Galli
Hanabi
Happy Salmon
Heat: Pedal to the Metal
Hitster
Hive
Imhotep
Jaipur
Jenga
Just One
Karuba
King of Tokyo
Kingdomino
Klaverjassen
Koehandel
Las Vegas
Letters from Whitechapel
Levensweg|The Game of Life|Game of Life
Love Letter
Mahjong
Mastermind
Memory
Mens Erger Je Niet!|Ludo
Monopoly
Mr. Jack
Munchkin
Mysterium
Mijnenveger
Nemesis
Newton
Pandemic
Pandemic Legacy
Party & Co
Patchwork
Perudo|Liar's Dice
Photosynthesis
Pictionary
Poker
Power Grid|Hoogspanning
Puerto Rico
Quarto
Quoridor
Qwirkle
Qwixx
Qwinto
Ramses II
Regenwormen|Pickomino
Risk
Root
Rummikub
Saboteur
Saint Petersburg|Sint Petersburg
Santorini
Schaken|Chess
Scotland Yard
Scrabble
Scythe
Secret Hitler
Sequence
Set
Skip-Bo
Skull|Skull & Roses
Skull King
Skyjo
Small World
Smart 10
Splendor
Splendor Duel
Spirit Island
Star Realms
Stef Stuntpiloot
Stone Age
Stratego
Sushi Go!
Sushi Go Party!
Talisman
Terraforming Mars
Terra Mystica
The Crew
The Game
The Mind
The Resistance
The Resistance: Avalon|Avalon
Ticket to Ride
Ticket to Ride: Europe
Tiny Towns
Toepen
Triominos|Triomino|Tri-Ominos
Trivial Pursuit
Twilight Imperium
Uno
Unlock!
Vier op een rij|4 op een rij|Connect Four|Connect 4
Viticulture
Weerwolven|De Weerwolven van Wakkerdam|Weerwolven van Wakkerdam|Werewolves of Miller's Hollow
Welcome To
Wie is het?|Guess Who
Wingspan|Vleugelslag
Wizard
Yahtzee
Zeeslag|Battleship
`;

/** The same game gives the same key: "The Crew", "de crew" and "Crew (bordspel)" are one game. */
export function gameKey(name: string): string {
	return keyOfWords(keyWords(name));
}

/** The first half of gameKey(): letters and digits only, with single spaces */
export function keyWords(text: string): string {
	const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/['’`]/g, '');
	return plain.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The second half, for a text that went through keyWords() */
export function keyOfWords(words: string): string {
	let short = words.replace(/^(the|de|het|een) (?=.)/, '');
	// The check first, because this pattern is slow and nearly no name ends like that
	if (/(?:bordspel|game)$/.test(short)) short = short.replace(/(?<=.) ?(het |the )?(bordspel|board ?game)$/, '');
	short = short
		.replace(/ (and|en) /g, ' ')
		.replaceAll(' ', '');
	return short || words.replaceAll(' ', '');
}

/** A typed name in neat form, or null when it cannot be a name. */
export function parseGameName(raw: string): string | null {
	const name = raw.replace(/\s+/g, ' ').trim();
	if (!gameKey(name) || name.length > MAX_GAME_NAME) return null;
	return name[0].toUpperCase() + name.slice(1);
}

export interface GameOption {
	name: string;
	/** Every name this game is known by, including `name` */
	names: string[];
	/** How often it was played; 0 for a game from the catalogue */
	count: number;
}

const catalogue: GameOption[] = CATALOGUE.trim().split('\n').map((line) => {
	const names = line.split('|');
	return { name: names[0], names, count: 0 };
});
const catalogueByKey = new Map(catalogue.flatMap((g) => g.names.map((n) => [gameKey(n), g] as const)));

const STARTERS = ['Catan', 'Ticket to Ride', 'Azul', 'Carcassonne', 'Codenames', 'Regenwormen', 'Skyjo', '30 Seconds'];

/** The games to log with one tap: what was played lately, then most often, then well-known ones. `recent` is newest first. */
export function favouriteGames(games: GameOption[], recent: string[], amount = 8): GameOption[] {
	const byName = new Map(games.map((g) => [g.name, g]));
	const lately = [...new Set(recent)].slice(0, amount / 2);
	const often = games.toSorted((a, b) => b.count - a.count).map((g) => g.name);
	const known = new Set(games.flatMap((g) => g.names.map(gameKey)));
	const starters = STARTERS.filter((name) => !known.has(gameKey(name)));
	return [...new Set([...lately, ...often, ...starters])].slice(0, amount).map((name) => byName.get(name) ?? { name, names: [name], count: 0 });
}

export function findCatalogueGame(key: string): GameOption | undefined {
	return catalogueByKey.get(key);
}

/** The games of the list plus the ones from the catalogue that are not in it yet. */
export function withCatalogue(games: GameOption[]): GameOption[] {
	const known = new Set(games.flatMap((g) => g.names.map(gameKey)));
	return [...games, ...catalogue.filter((g) => !g.names.some((n) => known.has(gameKey(n))))];
}

/** Number of typing mistakes between two words (Levenshtein). */
export function distance(a: string, b: string): number {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) {
			next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		row = next;
	}
	return row[b.length];
}

/** The same as `distance(a, b) === 1`, but quick enough to compare every word of a whole chat */
export function oneMistake(a: string, b: string): boolean {
	if (a.length < b.length) [a, b] = [b, a];
	if (a === b || a.length - b.length > 1) return false;
	let at = 0;
	while (at < b.length && a[at] === b[at]) at++;
	return a.slice(at + 1) === b.slice(a.length === b.length ? at + 1 : at);
}

/** Names that are ordinary words as well: in a text they only count when written like the game. */
export const AMBIGUOUS_GAMES = new Set(
	['Set', 'Exit', 'Memory', 'Root', 'Risk', 'Coup', 'Hive', 'Poker', 'Sequence', 'Domino', 'Wizard', 'Unlock!', 'Newton', 'The Game', 'The Mind', 'The Crew', 'Welcome To', 'Just One', 'Clue', 'Chess', 'Checkers', 'Skull', 'Nemesis', 'Imhotep', 'Cranium', 'Citadels', 'Las Vegas'].map(gameKey)
);

/** How well a typed key fits a game's key: 0 is the same, higher is worse, null is no match. */
function rank(typed: string, key: string): number | null {
	if (typed === key) return 0;
	if (key.startsWith(typed)) return 1;
	if (typed.length >= 2 && key.includes(typed)) return 2;
	const mistakes = typed.length < 4 ? 0 : typed.length < 8 ? 1 : 2;
	if (mistakes && key.length >= 4) {
		if (distance(typed, key) <= mistakes) return 3;
		// Still typing: compare with the beginning
		if (key.length > typed.length && distance(typed, key.slice(0, typed.length)) <= mistakes) return 4;
	}
	// "Catan Zeevaarders" may just be Catan
	if (key.length >= 4 && typed.includes(key)) return 5;
	return null;
}

export interface GameMatch {
	game: GameOption;
	/** The other name that matched, when it was not the game's own name */
	via: string | null;
	exact: boolean;
}

/** Games that look like what was typed, best first. */
export function searchGames(text: string, games: GameOption[], limit = 6): GameMatch[] {
	const typed = gameKey(text);
	if (!typed) return [];
	const found: { game: GameOption; via: string | null; score: number }[] = [];
	for (const game of games) {
		let best: { name: string; score: number } | null = null;
		for (const name of [game.name, ...game.names]) {
			const score = rank(typed, gameKey(name));
			if (score !== null && (!best || score < best.score)) best = { name, score };
		}
		if (best) found.push({ game, via: gameKey(best.name) === gameKey(game.name) ? null : best.name, score: best.score });
	}
	return found
		.sort((a, b) => a.score - b.score || b.game.count - a.game.count || a.game.name.localeCompare(b.game.name))
		.slice(0, limit)
		.map(({ game, via, score }) => ({ game, via, exact: score === 0 }));
}

const digits = (key: string) => key.replace(/\D/g, '');

/** Games in the list that may be the same one under two names. Whether they are is for a person to decide. */
export function similarGames<T extends GameOption>(games: T[]): [T, T][] {
	const keyed = games.map((game) => ({ game, key: gameKey(game.name) }));
	const pairs: [T, T][] = [];
	for (const [i, a] of keyed.entries()) {
		for (const b of keyed.slice(i + 1)) {
			// The catalogue knows that Ticket to Ride and its Europe version are two games
			if (catalogueByKey.has(a.key) && catalogueByKey.has(b.key)) continue;
			const [short, long] = a.key.length <= b.key.length ? [a.key, b.key] : [b.key, a.key];
			if (short.length < 4) continue;
			const typo = long.length - short.length <= 2 && digits(a.key) === digits(b.key) && distance(short, long) <= (short.length < 8 ? 1 : 2);
			if (typo || long.includes(short)) pairs.push(a.game.count >= b.game.count ? [a.game, b.game] : [b.game, a.game]);
		}
	}
	return pairs;
}
