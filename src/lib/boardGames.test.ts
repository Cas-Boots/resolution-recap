import assert from 'node:assert/strict';
import { test } from 'vitest';
import { distance, favouriteGames, gameKey, oneMistake, parseGameName, searchGames, similarGames, withCatalogue } from './boardGames';
import { findGames, indexGames, parseChat, readChatFile, readMessage, selectMessages } from './whatsapp';

const people = ['Bastiaan', 'Cas', 'Eva', 'Joris', 'Liz', 'Rik'].map((name, i) => ({ id: i + 1, name }));
const game = (name: string, count = 1, names = [name]) => ({ name, names, count });
const index = indexGames(withCatalogue([]));
const TODAY = '2027-03-20';
const games = (text: string) => findGames(text, index).map((g) => (g.times > 1 ? `${g.times}x ${g.name}` : g.name));
const read = (line: string) => {
	const p = readMessage(parseChat(line, TODAY).messages[0], people, index);
	return { ...p, people: p.people.map((id) => people[id - 1].name) };
};

test('spellings of one game share a key', () => {
	for (const name of ['the crew', 'De Crew', 'Crew (bordspel)', 'CREW!']) assert.equal(gameKey(name), gameKey('The Crew'));
	assert.equal(gameKey('Bärenpark'), gameKey('barenpark'));
	assert.notEqual(gameKey('7 Wonders'), gameKey('7 Wonders Duel'));
	assert.equal(gameKey('Het Bordspel').length > 0, true);
	assert.equal(parseGameName(' !! '), null);
});

test('no name in the catalogue belongs to two games', () => {
	const all = withCatalogue([]).flatMap((g) => [...new Set(g.names.map(gameKey))]);
	assert.deepEqual(all.filter((k, i) => all.indexOf(k) !== i), []);
});

test('searching finds typos and other names', () => {
	const first = (text: string) => searchGames(text, withCatalogue([]))[0]?.game.name;
	assert.equal(first('kolonisten'), 'Catan');
	assert.equal(first('azull'), 'Azul');
	assert.equal(first('carcasonne'), 'Carcassonne');
	assert.equal(first('tiket to ride'), 'Ticket to Ride');
	assert.equal(first('xyzzy'), undefined);
});

test('similar games are offered once, known different games are not', () => {
	const pairs = similarGames([game('Krakel'), game('Krakell', 3), game('Ticket to Ride'), game('Ticket to Ride: Europe'), game('Spel 1'), game('Spel 2')]);
	assert.deepEqual(pairs.map(([a, b]) => [a.name, b.name]), [['Krakell', 'Krakel']]);
});

test('reads every WhatsApp format', () => {
	for (const line of [
		'14-03-2027 21:03 - Eva: Azul',
		'14-03-27 21:03 - Eva: Azul',
		'[14-03-2027 21:03:12] Eva: Azul',
		'\u200e[14-03-2027, 21:03:12] Eva: Azul',
		'[14-03 21:03] Eva: Azul',
		'[21:03, 14-3-2027] Eva: Azul',
		'3/14/27, 9:03\u202fPM - Eva: Azul',
		'14.03.27, 21:03 - Eva: Azul'
	]) {
		assert.deepEqual(read(line), { date: '2027-03-14', people: ['Eva'], games: [{ name: 'Azul', times: 1 }] }, line);
	}
});

test('a date without a year is the last time it was that day', () => {
	assert.equal(parseChat('[24-12 21:03] Eva: Azul', TODAY).messages[0].date, '2026-12-24');
});

test('handles long messages, photos and group notices', () => {
	const { messages, photos } = parseChat(
		[
			'14-03-2027 20:00 - Eva heeft Cas toegevoegd',
			'dit hoort nergens bij',
			'14-03-2027 21:03 - Eva: Vanavond:',
			'Azul',
			'2x Catan <Dit bericht is bewerkt>',
			'14-03-2027 21:04 - Cas: <Media weggelaten>',
			'14-03-2027 21:05 - Cas: IMG-20270314-WA0001.jpg (bestand bijgevoegd)',
			'Wingspan!',
			'14-03-2027 21:05 - Cas: \u200eafbeelding weggelaten'
		].join('\n'),
		TODAY
	);
	assert.deepEqual(messages.map((m) => m.text), ['Vanavond:\nAzul\n2x Catan', 'Wingspan!']);
	assert.equal(photos, 2);
});

test('the same message has the same key in an export and when copied', () => {
	const key = (line: string) => parseChat(line, TODAY).messages[0].key;
	assert.equal(key('14-03-2027 21:03 - Eva: Azul'), key('[14-03-2027 21:03:12] Eva: Azul'));
	assert.notEqual(key('14-03-2027 21:03 - Eva: Azul'), key('15-03-2027 21:03 - Eva: Azul'));
	assert.equal(key('Azul'), null);
});

test('finds games in a sentence', () => {
	assert.deepEqual(games('Net 2x azul en kolonisten van catan gedaan'), ['2x Azul', 'Catan']);
	assert.deepEqual(games('7 wonders duel en daarna 30 seconds'), ['7 Wonders Duel', '30 Seconds']);
	assert.deepEqual(games('drie potjes Qwixx, Carcasonne 2 keer'), ['3x Qwixx', '2x Carcassonne']);
	assert.deepEqual(games('ticket to ride europe'), ['Ticket to Ride: Europe']);
	assert.deepEqual(games('we set the exit at the game'), []);
	assert.deepEqual(games('The Mind en Set'), ['The Mind', 'Set']);
	assert.deepEqual(games('3× Skyjo'), ['3x Skyjo']);
});

test('one mistake is a distance of one', () => {
	const words = ['', 'a', 'ab', 'ba', 'abc', 'acb', 'abcd', 'abd', 'xbcd', 'abcde', 'bcde', 'aab', 'abb', 'aabb', 'abab'];
	for (const a of words) for (const b of words) assert.equal(oneMistake(a, b), distance(a, b) === 1, `${a} ${b}`);
});

test('finds who played and when', () => {
	assert.deepEqual(read('14-03-2027 21:03 - Bas van Dam: Azul met Liz en joris').people, ['Bastiaan', 'Liz', 'Joris']);
	assert.equal(read('14-03-2027 21:03 - Eva: Azul met iedereen').people.length, 6);
	assert.equal(read('14-03-2027 00:40 - Eva: Azul').date, '2027-03-13');
	assert.equal(read('01-03-2027 12:00 - Eva: gisteren Azul').date, '2027-02-28');
	assert.deepEqual(read('14-03-2027 21:03 - +31 6 12345678: Azul').people, []);
});

test('a whole chat is reduced to this year and to games', () => {
	const small = Array.from({ length: 40 }, (_, i) => `14-03-2027 21:${10 + i} - Eva: hoi ${i}`);
	const chat = [...small, '14-03-2026 21:03 - Eva: Azul', '14-03-2027 22:03 - Eva: Azul', '14-03-2027 22:04 - Eva: leuk spelletje gedaan'].join('\n');
	assert.deepEqual(selectMessages(parseChat(chat, TODAY).messages, index, 2027).map((m) => m.text), ['Azul', 'leuk spelletje gedaan']);
	assert.equal(selectMessages(parseChat(small.slice(0, 5).join('\n'), TODAY).messages, index, 2027).length, 5);
});

test('reads a long chat quickly', () => {
	const chat = Array.from({ length: 20_000 }, (_, i) => `14-03-2027 21:03 - Eva: dit is bericht nummer ${i} over het weekend en wat we gaan eten`).join('\n');
	const start = performance.now();
	selectMessages(parseChat(chat, TODAY).messages, index, 2027);
	assert.ok(performance.now() - start < 5000);
});

test('reads a plain text file', async () => {
	assert.equal(await readChatFile(new Blob(['14-03-2027 21:03 - Eva: Azul'])), '14-03-2027 21:03 - Eva: Azul');
});

test('tiles show recent games first and are never empty', () => {
	assert.equal(favouriteGames([], []).length, 8);
	const tiles = favouriteGames([game('Krakel', 9), game('Uno', 1), game('Catan', 2, ['Catan', 'Kolonisten van Catan'])], ['Uno', 'Uno']).map((g) => g.name);
	assert.deepEqual(tiles.slice(0, 3), ['Uno', 'Krakel', 'Catan']);
	assert.equal(new Set(tiles).size, 8);
});
