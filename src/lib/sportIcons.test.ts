import { afterEach, describe, expect, it } from 'vitest';
import { sportIcon } from './sportIcons';
import { setCustomSports, SPORTS } from './sports';

afterEach(() => setCustomSports([]));

describe('sportIcon', () => {
	it('has a different pictogram for every sport', () => {
		const icons = SPORTS.map((s) => sportIcon(s.value));
		expect(icons.every((i) => 'svg' in i)).toBe(true);
		expect(new Set(icons.map((i) => JSON.stringify(i))).size).toBe(SPORTS.length);
	});

	it('follows the emoji of a sport added by the group', () => {
		setCustomSports([
			{ value: 'riding', name: 'Riding', emoji: '🐎', status: 'approved' },
			{ value: 'darts', name: 'Darts', emoji: null, status: 'new' },
			{ value: 'fishing', name: 'Fishing', emoji: '🎣', status: 'approved' }
		]);
		expect(sportIcon('riding')).toHaveProperty('svg');
		expect(sportIcon('darts')).toEqual(sportIcon('other'));
		expect(sportIcon('fishing')).toEqual({ emoji: '🎣' });
	});

	it('knows old names and falls back to the medal', () => {
		expect(sportIcon('soccer')).toEqual(sportIcon('football'));
		expect(sportIcon('something unknown')).toEqual(sportIcon('other'));
	});
});
