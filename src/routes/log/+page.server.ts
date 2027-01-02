import { isSporting } from '#lib/metrics.ts';
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';
import { getActiveMetrics, getActivePeople, getActiveSeason, getEntriesForPerson, getEntryPhotos, getGoal, getSeasonByYear, getSportTiles, getUsualPace } from '#lib/server/db/index.ts';
import { closest } from '#lib/achievements.ts';
import { getAchievements } from '#lib/server/achievements.ts';
import { requireLogin } from '#lib/server/auth.ts';
import { goalChangeDeadline, goalsLocked, localDateString, missesPhoto } from '#lib/seasonRules.ts';

// The participant's own page: only their own data
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	const { personId } = locals;
	// The reserve PIN is nobody in the group
	if (personId === undefined) redirect(302, resolve('admin'));
	const person = getActivePeople().find((p) => p.id === personId)!;
	const season = getActiveSeason();
	const metrics = getActiveMetrics();
	const today = localDateString();
	const sporting = metrics.find((m) => isSporting(m.name));
	const entries = season ? getEntriesForPerson(season.id, personId, 1000) : [];

	const achievements = (season && getAchievements(season).get(personId)) || [];
	const previous = season ? getSeasonByYear(season.year - 1) : undefined;
	const previousSports = previous ? getEntriesForPerson(previous.id, personId, 1000).filter((e) => e.metric_id === sporting?.id) : [];
	const previousCount = previousSports.filter((e) => e.proof_status !== 'rejected').length;

	return {
		person: { name: person.name, emoji: person.emoji },
		personId,
		season,
		metrics,
		sportingMetricId: sporting?.id ?? null,
		goal: season && sporting ? (getGoal(season.id, personId, sporting.id)?.target ?? null) : null,
		goalDeadline: season ? goalChangeDeadline(season.year) : null,
		goalLocked: season ? goalsLocked(season.year, today) : false,
		sportTiles: getSportTiles(today)(personId),
		sportingCount: entries.filter((e) => e.metric_id === sporting?.id && e.proof_status !== 'rejected').length,
		previous: previous && previousCount > 0 ? { year: previous.year, count: previousCount } : null,
		usual: season ? getUsualPace(season.year, person.name) : 0,
		achievements: { earned: achievements.filter((a) => a.date).length, next: closest(achievements, 1).at(0) ?? null },
		photoRequests: entries.filter(missesPhoto).map((e) => ({
			id: e.id,
			metric_id: e.metric_id,
			entry_date: e.entry_date,
			tags: e.tags
		})),
		entries: entries.slice(0, 30).map((e) => ({
			id: e.id,
			metric_id: e.metric_id,
			entry_date: e.entry_date,
			tags: e.tags,
			photos: getEntryPhotos(e).map((photo) => photo.slice(0, 8)),
			votedOut: e.proof_status === 'rejected'
		}))
	};
};
