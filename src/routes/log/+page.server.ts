import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { PageServerLoad } from './$types';
import { getActiveMetrics, getActivePeople, getActiveSeason, getEntriesForPerson, getGoal, getSeasonByYear } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { favouriteSports } from '$lib/sports';
import { goalChangeDeadline, goalsLocked, localDateString, needsNewPhoto } from '$lib/seasonRules';

// The participant's own page. Only return their own data: the group standings stay a surprise.
export const load: PageServerLoad = async ({ locals }) => {
	if (locals.role === 'tracker' || locals.role === 'admin') redirect(302, `${base}/`);
	requireRole(locals, 'participant');

	const personId = locals.personId!;
	const person = getActivePeople().find((p) => p.id === personId)!;
	const season = getActiveSeason();
	const metrics = getActiveMetrics();
	const today = localDateString();
	const sporting = metrics.find((m) => m.name.toLowerCase() === 'sporting');
	const entries = season ? getEntriesForPerson(season.id, personId, 1000) : [];

	const previous = season ? getSeasonByYear(season.year - 1) : undefined;
	const previousSports = previous ? getEntriesForPerson(previous.id, personId, 1000).filter((e) => e.metric_id === sporting?.id) : [];
	const previousCount = previousSports.length;

	return {
		person: { name: person.name, emoji: person.emoji },
		personId,
		season,
		metrics,
		sportingMetricId: sporting?.id ?? null,
		goal: season && sporting ? (getGoal(season.id, personId, sporting.id)?.target ?? null) : null,
		goalDeadline: season ? goalChangeDeadline(season.year) : null,
		goalLocked: season ? goalsLocked(season.year, today) : false,
		sportTiles: favouriteSports([...entries.filter((e) => e.metric_id === sporting?.id), ...previousSports].map((e) => e.tags ?? '')),
		sportingCount: entries.filter((e) => e.metric_id === sporting?.id).length,
		previous: previous && previousCount > 0 ? { year: previous.year, count: previousCount } : null,
		photoRequests: entries.filter(needsNewPhoto).map((e) => ({
			id: e.id,
			metric_id: e.metric_id,
			entry_date: e.entry_date,
			tags: e.tags,
			rejected: e.proof_status === 'rejected',
			reason: e.proof_note
		})),
		entries: entries.slice(0, 30).map((e) => ({
			id: e.id,
			metric_id: e.metric_id,
			entry_date: e.entry_date,
			tags: e.tags,
			hasPhoto: !!e.photo
		}))
	};
};
