import { isSporting } from '$lib/metrics';
import type { PageServerLoad } from './$types';
import { localDateString } from '$lib/seasonRules';
import { getViewedSeason, getActivePeople, getActiveMetrics, getEntriesForSeason, getGoalsForSeason, getStreaks } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');

	const season = getViewedSeason(locals);
	if (!season) return { season: null, finished: false, metrics: [], participants: [] };

	const today = localDateString();
	const finished = today > `${season.year}-12-31`;
	const metrics = getActiveMetrics()
		.map((m) => ({ id: m.id, name: m.name, nameNl: m.name_nl, emoji: m.emoji }))
		.sort((a, b) => Number(isSporting(b.name)) - Number(isSporting(a.name)));
	const goals = getGoalsForSeason(season.id);
	const entries = getEntriesForSeason(season.id);
	const streaks = metrics.flatMap((m) => getStreaks(season.id, m.id));

	const participants = getActivePeople().map((person) => {
		const own = entries.filter((e) => e.person_id === person.id);
		const lastEntry = own.reduce<string | null>((latest, e) => (latest === null || e.entry_date > latest ? e.entry_date : latest), null);
		return {
			id: person.id,
			name: person.name,
			emoji: person.emoji,
			lastEntry,
			daysSinceLastEntry: lastEntry && !finished ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastEntry)) / 86400000)) : null,
			streak: finished ? 0 : Math.max(0, ...streaks.filter((s) => s.person_id === person.id).map((s) => s.current_daily_streak)),
			// Goals are per metric: cakes do not count towards a sporting goal
			counts: metrics.map((m) => ({
				metricId: m.id,
				count: own.filter((e) => e.metric_id === m.id).length,
				goal: goals.find((g) => g.person_id === person.id && g.metric_id === m.id)?.target ?? null
			}))
		};
	});

	return { season: { year: season.year }, finished, metrics, participants };
};
