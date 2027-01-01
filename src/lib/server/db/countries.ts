import { db } from './connection';

export interface CountryVisit {
	id: number;
	season_id: number;
	person_id: number;
	country_code: string;
	country_name: string;
	visited_at: string;
}

export interface CountryVisitWithPerson extends CountryVisit {
	person_name: string;
	person_emoji: string;
}

// Countries visited functions
export function getCountriesVisitedForSeason(seasonId: number): CountryVisitWithPerson[] {
	return db.prepare(`
		SELECT cv.*, p.name as person_name, p.emoji as person_emoji
		FROM countries_visited cv
		JOIN people p ON cv.person_id = p.id
		WHERE cv.season_id = ?
		ORDER BY p.name, cv.country_name
	`).all(seasonId) as CountryVisitWithPerson[];
}

export function addCountryVisit(seasonId: number, personId: number, countryCode: string, countryName: string): CountryVisit {
	db.prepare(`
		INSERT OR IGNORE INTO countries_visited (season_id, person_id, country_code, country_name)
		VALUES (?, ?, ?, ?)
	`).run(seasonId, personId, countryCode.toUpperCase(), countryName);
	
	return db.prepare(`
		SELECT * FROM countries_visited WHERE season_id = ? AND person_id = ? AND country_code = ?
	`).get(seasonId, personId, countryCode.toUpperCase()) as CountryVisit;
}

export function removeCountryVisit(seasonId: number, personId: number, countryCode: string): void {
	db.prepare(`
		DELETE FROM countries_visited WHERE season_id = ? AND person_id = ? AND country_code = ?
	`).run(seasonId, personId, countryCode.toUpperCase());
}

export function getCountriesStats(seasonId: number): { person_id: number; person_name: string; person_emoji: string; country_count: number; countries: string[] }[] {
	const visits = db.prepare(`
		SELECT cv.person_id, p.name as person_name, p.emoji as person_emoji, cv.country_name, cv.country_code
		FROM countries_visited cv
		JOIN people p ON cv.person_id = p.id
		WHERE cv.season_id = ?
		ORDER BY p.name, cv.country_name
	`).all(seasonId) as { person_id: number; person_name: string; person_emoji: string; country_name: string; country_code: string }[];

	const grouped = new Map<number, { person_name: string; person_emoji: string; countries: string[] }>();
	
	for (const visit of visits) {
		if (!grouped.has(visit.person_id)) {
			grouped.set(visit.person_id, { person_name: visit.person_name, person_emoji: visit.person_emoji, countries: [] });
		}
		grouped.get(visit.person_id)!.countries.push(visit.country_name);
	}

	return [...grouped.entries()].map(([person_id, data]) => ({
		person_id,
		person_name: data.person_name,
		person_emoji: data.person_emoji,
		country_count: data.countries.length,
		countries: data.countries
	})).sort((a, b) => b.country_count - a.country_count);
}
