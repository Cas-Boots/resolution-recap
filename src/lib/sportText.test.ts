import { afterEach, describe, expect, it } from 'vitest';
import { setCustomSports } from './sports';
import { sportInText } from './sportText';

afterEach(() => setCustomSports([]));

describe('sportInText', () => {
	it.each([
		['Lekker gepadeld!', 'padel'],
		['HARDLOPEN in de regen 🌧️', 'running'],
		['Gepadelt met Rik', 'padel'],
		['gefietst', 'cycling'],
		['leg day 💪', 'gym'],
		['Skiën in Oostenrijk', 'skiing'],
		['indoor skiën', 'indoor-skiing'],
		['Potje table tennis', 'table-tennis'],
		['🏋️ Fitness 📅 Vandaag', 'gym']
	])('%s', (text, sport) => expect(sportInText(text)).toBe(sport));
	it.each(['', 'Helemaal kapot', 'Taart verdiend', 'Geen gym maar padel', 'Gymnasium', 'Goede workout', 'Step by step', 'Anders', '🔥'])('says nothing about "%s"', (text) => expect(sportInText(text)).toBeNull());
	it('knows added sports once they are approved', () => {
		setCustomSports([{ value: 'curling', name: 'Curling', emoji: null, status: 'approved' }, { value: 'darts', name: 'Darts', emoji: null, status: 'new' }]);
		expect(sportInText('Avondje curling')).toBe('curling');
		expect(sportInText('Avondje darts')).toBeNull();
	});
});
