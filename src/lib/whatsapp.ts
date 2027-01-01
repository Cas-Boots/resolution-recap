// Reads copied or exported WhatsApp messages, to fill in which board games were played.
// Runs in the browser: the messages themselves are never sent to the server.
import { AMBIGUOUS_GAMES, distance, gameKey, type GameOption } from './boardGames';

export interface ChatMessage {
	/** Recognises the message when the same chat is read again; null for text without a date */
	key: string | null;
	/** YYYY-MM-DD, or null for text without a date */
	date: string | null;
	hour: number;
	sender: string | null;
	text: string;
}

const DATE = String.raw`(\d{1,4})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?`;
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\s?([ap])\.?\s?m\.?)?`;
// Exports: "01-01-2027 21:03 - Eva: ..." (Android) and "[01-01-2027 21:03:12] Eva: ..." (iPhone).
// Copied messages: "[01-01 21:03] Eva: ..." (phone) and "[21:03, 1-1-2027] Eva: ..." (web).
const DATE_FIRST = new RegExp(`^(\\[)?${DATE},?\\s${TIME}(?:\\](?=\\s|$)| -(?=\\s))\\s?(.*)$`, 'i');
const TIME_FIRST = new RegExp(`^\\[${TIME},?\\s${DATE}\\]\\s?(.*)$`, 'i');

const MEDIA = [
	/<[^<>]*(?:weggelaten|omitted|bijgevoegd|attached)[^<>]*>/gi,
	/^\S+\.\w{3,4} \((?:bestand bijgevoegd|file attached)\)/gim,
	/^(?:afbeelding|foto|video|sticker|gif|audio|image|photo) (?:weggelaten|omitted)$/gim
];
const EDITED = /<(?:dit bericht is bewerkt|this message was edited)\.?>/gi;

function hash(text: string): string {
	// cyrb53: short and good enough to tell messages in one chat apart
	let a = 0xdeadbeef;
	let b = 0x41c6ce57;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		a = Math.imul(a ^ c, 2654435761);
		b = Math.imul(b ^ c, 1597334677);
	}
	a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
	b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
	return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function previousDay(date: string): string {
	return new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
}

/** Splits a chat into messages. `photos` counts the photos without any text. */
export function parseChat(raw: string, today: string): { messages: ChatMessage[]; photos: number } {
	const found: { parts: [string, string, string | undefined]; time: string; hour: number; sender: string; lines: string[] }[] = [];
	const loose: string[] = [];
	let current: string[] | null = loose;
	let headers = 0;

	for (const original of raw.split(/\r?\n/)) {
		const line = original.replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '').replace(/[\u00a0\u202f]/g, ' ');
		const d = DATE_FIRST.exec(line);
		const t = d ? null : TIME_FIRST.exec(line);
		if (!d && !t) {
			current?.push(line);
			continue;
		}
		headers++;
		const [day, month, year, h, min, half, rest] = d ? d.slice(2) : [t![4], t![5], t![6], t![1], t![2], t![3], t![7]];
		const message = /^([^:]{1,60}): ?(.*)$/.exec(rest);
		if (!message) {
			current = null; // "Eva has left the group"
			continue;
		}
		const hour = half ? (Number(h) % 12) + (half.toLowerCase() === 'p' ? 12 : 0) : Number(h);
		current = [message[2]];
		found.push({ parts: [day, month, year], time: `${hour}:${min}`, hour, sender: message[1].replace(/^~ ?/, '').trim(), lines: current });
	}

	// Text without dates: a single copied message, or a list somebody typed
	if (headers === 0) {
		const text = loose.join('\n').trim();
		return { messages: text ? [{ key: null, date: null, hour: 12, sender: null, text }] : [], photos: 0 };
	}

	// The order of day and month depends on the phone: one 1/25 tells it for the whole chat
	const monthFirst = found.some(({ parts }) => parts[0].length < 3 && Number(parts[1]) > 12);
	const messages = new Map<string, ChatMessage>();
	let photos = 0;
	for (const { parts, time, hour, sender, lines } of found) {
		const numbers = parts.map((p) => Number(p ?? 0));
		let date: string;
		if (parts[0].length === 4) date = iso(numbers[0], numbers[1], numbers[2]);
		else {
			const [d, m] = monthFirst ? [numbers[1], numbers[0]] : numbers;
			const thisYear = Number(today.slice(0, 4));
			// Without a year: the last time it was this day
			const year = parts[2] ? (numbers[2] < 100 ? 2000 + numbers[2] : numbers[2]) : iso(thisYear, m, d) > today ? thisYear - 1 : thisYear;
			date = iso(year, m, d);
		}
		const parsed = Date.parse(date);
		if (isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) continue;

		const whole = lines.join('\n').replace(EDITED, '').trim();
		const text = MEDIA.reduce((rest, pattern) => rest.replace(pattern, ''), whole).trim();
		if (!text) {
			if (whole) photos++;
			continue;
		}
		const key = hash([date, time, sender, text].join('|'));
		messages.set(key, { key, date, hour, sender, text });
	}
	return { messages: [...messages.values()], photos };
}

interface ChatPerson {
	id: number;
	name: string;
}

const plain = (word: string) => word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** The person a word is about: "Eva", or "Bas" for Bastiaan when nobody else fits. */
function personByWord(word: string, people: ChatPerson[]): number | null {
	const w = plain(word);
	const exact = people.find((p) => plain(p.name) === w);
	if (exact) return exact.id;
	if (w.length < 3) return null;
	const close = people.filter((p) => plain(p.name).startsWith(w));
	return close.length === 1 ? close[0].id : null;
}

const AMOUNTS: Record<string, number> = { twee: 2, drie: 3, vier: 4, vijf: 5, two: 2, three: 3, four: 4, five: 5 };
const TIMES_WORD = /^(x|keer|potjes?|potjes|rondjes|times|games)$/;

/** Words around a game that say how often: "2x Azul", "Azul 3 keer", "twee potjes Azul". */
function readTimes(before: string[], after: string[]): number {
	const amount = (word = '') => AMOUNTS[word] ?? (/^\d{1,2}$/.test(word) ? Number(word) : 0);
	for (const [first, second] of [[before.at(-2), before.at(-1)], [after[0], after[1]]]) {
		if (second && TIMES_WORD.test(second) && amount(first)) return amount(first);
	}
	for (const word of [before.at(-1), after[0]]) {
		const joined = /^(\d{1,2})x$/.exec(word ?? '');
		if (joined) return Number(joined[1]);
	}
	return 1;
}

export type GameIndex = { exact: Map<string, GameOption>; byLetter: Map<string, [string, GameOption][]> };

export function indexGames(games: GameOption[]): GameIndex {
	const exact = new Map<string, GameOption>();
	for (const game of games) for (const name of [game.name, ...game.names]) if (!exact.has(gameKey(name))) exact.set(gameKey(name), game);
	const byLetter: GameIndex['byLetter'] = new Map();
	for (const entry of exact) {
		if (entry[0].length < 7 || AMBIGUOUS_GAMES.has(entry[0])) continue;
		const list = byLetter.get(entry[0][0]) ?? [];
		byLetter.set(entry[0][0], [...list, entry]);
	}
	return { exact, byLetter };
}

const MAX_WORDS = 7;
/** Longer names are only recognised when spelled right */
const MAX_TYPO_WORDS = 4;

/** The games named in a text, longest names first so "7 Wonders Duel" is not also "7 Wonders". */
export function findGames(text: string, index: GameIndex): { name: string; times: number }[] {
	const words = text.replace(/×/g, 'x').match(/[\p{L}\p{N}\p{M}'’]+/gu) ?? [];
	const lower = words.map(plain);
	const taken = new Array<boolean>(words.length).fill(false);
	const hits: { at: number; name: string; times: number }[] = [];
	// Making a key is the slow part of reading a whole chat, and both rounds need the same ones
	const keys = new Map<string, string>();
	const keyOf = (written: string) => {
		let key = keys.get(written);
		if (key === undefined) keys.set(written, (key = gameKey(written)));
		return key;
	};

	for (const typos of [false, true]) {
		for (let size = Math.min(typos ? MAX_TYPO_WORDS : MAX_WORDS, words.length); size > 0; size--) {
			for (let at = 0; at + size <= words.length; at++) {
				if (taken.slice(at, at + size).some(Boolean)) continue;
				const written = words.slice(at, at + size).join(' ');
				const key = keyOf(written);
				let game: GameOption | undefined;
				if (!typos) {
					game = index.exact.get(key);
					// "set" and "exit" are mostly just words, "Set" and "Exit" are games
					if (game && AMBIGUOUS_GAMES.has(key) && ![game.name, ...game.names].includes(written)) game = undefined;
				} else if (key.length >= 7) {
					game = index.byLetter.get(key[0])?.find(([k]) => Math.abs(k.length - key.length) <= 1 && distance(k, key) === 1)?.[1];
				}
				if (!game) continue;
				taken.fill(true, at, at + size);
				hits.push({ at, name: game.name, times: readTimes(lower.slice(0, at), lower.slice(at + size)) });
			}
		}
	}
	const byName = new Map<string, number>();
	for (const hit of hits.sort((a, b) => a.at - b.at)) byName.set(hit.name, Math.max(hit.times, byName.get(hit.name) ?? 1));
	return [...byName].map(([name, times]) => ({ name, times }));
}

export interface Proposal {
	date: string | null;
	people: number[];
	games: { name: string; times: number }[];
}

/** What a message probably says. Always shown for checking, never saved by itself. */
export function readMessage(message: ChatMessage, people: ChatPerson[], index: GameIndex): Proposal {
	const words = message.text.match(/[\p{L}\p{M}]+/gu) ?? [];
	const everybody = /\b(iedereen|allemaal|met z['’]?n allen|everybody|everyone|all of us)\b/i.test(message.text);
	const sender = message.sender ? personByWord(message.sender.split(/\s/)[0], people) : null;
	// A whole name counts without a capital too, a shortened one does not: "bas" is also just a word
	const named = words.filter((w) => w.length >= 3).map((w) => personByWord(w, people.filter((p) => plain(p.name) === plain(w) || /^\p{Lu}/u.test(w))));
	const ids = everybody ? people.map((p) => p.id) : [sender, ...named].filter((id): id is number => id !== null);

	let date = message.date;
	// An evening ends after midnight, and "yesterday" is the day before
	if (date && (message.hour < 5 || /\b(gisteren|gisteravond|yesterday|last night)\b/i.test(message.text))) date = previousDay(date);
	return { date, people: [...new Set(ids)], games: findGames(message.text, index) };
}

const PLAY_WORDS = /\b(bordspel\w*|spelletjes?|potjes?|gespeeld|board ?games?)\b/i;
/** Up to this many messages were picked by hand, so none of them is left out */
const PICKED = 30;

/** The messages worth looking at. From a whole chat only those of this year that seem to be about a game. */
export function selectMessages(messages: ChatMessage[], index: GameIndex, year: number): ChatMessage[] {
	if (messages.length <= PICKED) return messages;
	return messages.filter((m) => m.date! >= `${year}-01-01` && (PLAY_WORDS.test(m.text) || findGames(m.text, index).length > 0));
}

/** The text of an exported chat: the .txt itself, or the .zip around it. */
export async function readChatFile(file: Blob): Promise<string> {
	const bytes = new DataView(await file.arrayBuffer());
	if (bytes.byteLength < 22 || bytes.getUint32(0, true) !== 0x04034b50) return file.text();

	let end = bytes.byteLength - 22;
	while (end > 0 && bytes.getUint32(end, true) !== 0x06054b50) end--;
	let at = bytes.getUint32(end + 16, true);
	for (let left = bytes.getUint16(end + 10, true); left > 0; left--) {
		const nameLength = bytes.getUint16(at + 28, true);
		const name = new TextDecoder().decode(new Uint8Array(bytes.buffer, at + 46, nameLength));
		if (name.endsWith('.txt')) {
			const local = bytes.getUint32(at + 42, true);
			const start = local + 30 + bytes.getUint16(local + 26, true) + bytes.getUint16(local + 28, true);
			const data = file.slice(start, start + bytes.getUint32(at + 20, true));
			if (bytes.getUint16(at + 10, true) === 0) return data.text();
			return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
		}
		at += 46 + nameLength + bytes.getUint16(at + 30, true) + bytes.getUint16(at + 32, true);
	}
	throw new Error('No chat in this file');
}
