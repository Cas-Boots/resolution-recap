import type { CountryInfo } from '#lib/countries.ts';

/** A country with its name in the chosen language. `name` stays English: that is what the database stores. */
export type Country = CountryInfo & { label: string };

export interface Visited {
	country: Country;
	visitors: { id: number; name: string; emoji: string }[];
}
