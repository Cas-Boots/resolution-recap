import { describe, expect, it } from 'vitest';
import { formatDay } from './dates';

describe('formatDay', () => {
	const date = new Date('2027-03-04T12:00:00');

	it('says the same as toLocaleDateString', () => {
		for (const locale of ['nl-NL', 'en-GB']) {
			for (const options of [{ weekday: 'short', day: 'numeric', month: 'long' }, { month: 'long' }, { weekday: 'long' }] as const) {
				expect(formatDay(date, locale, options)).toBe(date.toLocaleDateString(locale, options));
			}
		}
	});

	it('keeps locales and options apart', () => {
		expect(formatDay(date, 'nl-NL', { month: 'long' })).toBe('maart');
		expect(formatDay(date, 'en-GB', { month: 'long' })).toBe('March');
		expect(formatDay(date, 'nl-NL', { weekday: 'long' })).toBe('donderdag');
	});
});
