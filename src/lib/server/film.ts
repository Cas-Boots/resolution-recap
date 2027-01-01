import { isCake } from '$lib/metrics';
import { daysInYear, seasonDayOfYear } from '$lib/seasonRules';
import { canonicalSportTag } from '$lib/sports';
import type { Log } from '$lib/yearStory';
import { getActiveMetrics, getActivePeople, getAlbum, getCountedEntries, getGoalsForSeason, getSeasonByYear, getViewedSeason, type Season } from './db';
import { getPhotoSets } from './photoSets';
import { toPosts } from './posts';
import { sportingMetric } from './standings';

/**
 * The tracker can look at any season, also to prepare the evening. The others get the film of last year
 * from 1 January on, so that New Year's Eve stays a surprise. Before 2027 the results were a secret.
 */
export function filmSeason(locals: App.Locals, now = new Date()): Season | undefined {
	if (locals.role === 'tracker') return getViewedSeason(locals);
	const year = now.getFullYear() - 1;
	return year >= 2027 ? getSeasonByYear(year) : undefined;
}

const dayOf = (year: number, date: string) => seasonDayOfYear(year, new Date(year, Number(date.slice(5, 7)) - 1, Number(date.slice(8)))) - 1;

/** Everything the film shows; the sums are made in the browser */
export function getFilm(season: Season, locals: App.Locals, now = new Date()) {
	const year = season.year;
	const sporting = sportingMetric()?.id;
	const cake = getActiveMetrics().find((m) => isCake(m.name))?.id;
	const goals = getGoalsForSeason(season.id).filter((g) => g.metric_id === sporting);
	const people = getActivePeople();
	const index = new Map(people.map((p, i) => [p.id, i]));
	const names = new Map(people.map((p, i) => [p.name, i]));

	const logs: Log[] = getCountedEntries(season.id)
		.filter((e) => index.has(e.person_id) && (e.metric_id === sporting || e.metric_id === cake) && e.entry_date.startsWith(`${year}-`))
		.map((e) => ({
			person: index.get(e.person_id)!,
			day: dayOf(year, e.entry_date),
			month: Number(e.entry_date.slice(5, 7)) - 1,
			sport: e.metric_id === sporting && e.tags ? canonicalSportTag(e.tags) : null,
			cake: e.metric_id === cake
		}));
	const photos = toPosts(getAlbum(season.id, locals.role === 'tracker'), locals)
		.filter((p) => !p.votedOut && names.has(p.person.name) && p.photos.length > 0)
		.map((p) => ({ person: names.get(p.person.name)!, day: dayOf(year, p.entryDate), love: p.reactions.length + p.replies.length, post: p }))
		.sort((a, b) => a.day - b.day);

	return {
		year,
		running: now.getFullYear() === year && seasonDayOfYear(year, now) < daysInYear(year),
		days: now.getFullYear() === year ? seasonDayOfYear(year, now) : daysInYear(year),
		people: people.map((p) => ({ name: p.name, emoji: p.emoji, goal: goals.find((g) => g.person_id === p.id)?.target ?? null })),
		logs,
		photos,
		// Oldest first, like the rest of the film
		sets: getPhotoSets(season.id, locals).filter((s) => s.photos.length > 0).reverse()
	};
}

export type Film = ReturnType<typeof getFilm>;
