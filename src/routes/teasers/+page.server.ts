import { isSporting } from '#lib/metrics.ts';
import type { PageServerLoad } from './$types';
import {
	getViewedSeason,
	getSeasonStats,
	getEntriesForSeason,
	getActivePeople,
	getActiveMetrics,
	getGoalsForSeason,
	getStreaks
} from '#lib/server/db/index.ts';
import { requireManager } from '#lib/server/auth.ts';
import { goalChangeDeadline, localDateString } from '#lib/seasonRules.ts';

export interface TeaserMetric {
	name: string;
	nameNl: string | null;
}

/** Facts only, never a name; the page turns them into a message in the chosen language. */
export type Teaser =
	| { kind: 'today' | 'week'; count: number }
	| { kind: 'earlyBird' | 'nightOwl' | 'comeback' }
	| { kind: 'dayStreak' | 'weekStreak'; length: number }
	| { kind: 'groupMilestone'; metric: TeaserMetric; count: number }
	| { kind: 'personMilestone'; metric: TeaserMetric; count: number; people: number }
	| { kind: 'race'; metric: TeaserMetric; gap: number }
	| { kind: 'topThree'; metric: TeaserMetric; gap: number }
	| { kind: 'goalsMissing'; people: number; deadline: string };

const GROUP_MILESTONES = [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];
const PERSON_MILESTONES = [10, 25, 50, 75, 100, 150, 200];
// Below this a small gap says nothing: everyone is close at the start of the year
const RACE_FROM = 10;

/** The milestone that was passed at most `margin` ago */
function passed(milestones: number[], count: number, margin: number): number | undefined {
	return milestones.findLast((m) => count >= m && count <= m + margin);
}

export const load: PageServerLoad = async ({ locals }) => {
	requireManager(locals);

	const season = getViewedSeason(locals);
	if (!season) return { season: null, finished: false, teasers: [] };

	const now = new Date();
	const daysAgo = (days: number) => localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
	const today = daysAgo(0);
	const finished = today > `${season.year}-12-31`;

	const people = new Set(getActivePeople().map((p) => p.id));
	const metrics = getActiveMetrics();
	const stats = getSeasonStats(season.id);
	const entries = getEntriesForSeason(season.id).filter((e) => people.has(e.person_id) && e.entry_date <= today);
	const teasers: Teaser[] = [];

	if (!finished) {
		const sporting = metrics.find((m) => isSporting(m.name));
		const deadline = goalChangeDeadline(season.year);
		if (sporting && deadline && today <= deadline) {
			const withGoal = new Set(getGoalsForSeason(season.id).filter((g) => g.metric_id === sporting.id).map((g) => g.person_id));
			const missing = [...people].filter((id) => !withGoal.has(id)).length;
			if (missing > 0) teasers.push({ kind: 'goalsMissing', people: missing, deadline });
		}

		const todayCount = entries.filter((e) => e.entry_date === today).length;
		if (todayCount > 0) teasers.push({ kind: 'today', count: todayCount });
		const monday = daysAgo((now.getDay() + 6) % 7);
		const weekCount = entries.filter((e) => e.entry_date >= monday).length;
		if (weekCount > todayCount && weekCount >= 3) teasers.push({ kind: 'week', count: weekCount });

		// created_at is UTC; only count entries logged on the day itself
		const loggedAt = entries
			.map((e) => ({ date: e.entry_date, at: new Date(`${e.created_at.replace(' ', 'T')}Z`) }))
			.filter((e) => localDateString(e.at) === e.date);
		if (loggedAt.some((e) => e.date === today && e.at.getHours() >= 5 && e.at.getHours() < 8)) teasers.push({ kind: 'earlyBird' });
		if (loggedAt.some((e) => e.date === daysAgo(1) && e.at.getHours() >= 22)) teasers.push({ kind: 'nightOwl' });

		const datesByPerson = new Map<number, string[]>();
		for (const e of entries) datesByPerson.set(e.person_id, [...(datesByPerson.get(e.person_id) ?? []), e.entry_date]);
		const comeback = [...datesByPerson.values()].some((dates) => {
			const [latest, previous] = [...new Set(dates)].sort().reverse();
			return latest >= daysAgo(2) && previous !== undefined && Date.parse(latest) - Date.parse(previous) >= 14 * 86400000;
		});
		if (comeback) teasers.push({ kind: 'comeback' });
	}

	const streaks = metrics.flatMap((m) => getStreaks(season.id, m.id)).filter((s) => people.has(s.person_id));
	const days = Math.max(0, ...streaks.map((s) => (finished ? s.longest_daily_streak : s.current_daily_streak)));
	const weeks = Math.max(0, ...streaks.map((s) => (finished ? s.longest_weekly_streak : s.current_weekly_streak)));
	if (days >= 3) teasers.push({ kind: 'dayStreak', length: days });
	if (weeks >= (finished ? 9 : 4)) teasers.push({ kind: 'weekStreak', length: weeks });

	for (const { id, name, name_nl } of metrics) {
		const metric = { name, nameNl: name_nl };
		const counts = stats.filter((s) => s.metric_id === id).map((s) => s.count).sort((a, b) => b - a);

		const total = counts.reduce((sum, count) => sum + count, 0);
		const groupMilestone = finished
			? GROUP_MILESTONES.findLast((m) => total >= m)
			: passed(GROUP_MILESTONES, total, total >= 100 ? 10 : 4);
		if (groupMilestone) teasers.push({ kind: 'groupMilestone', metric, count: groupMilestone });

		if (!finished) {
			const perMilestone = new Map<number, number>();
			for (const count of counts) {
				const milestone = passed(PERSON_MILESTONES, count, 2);
				if (milestone) perMilestone.set(milestone, (perMilestone.get(milestone) ?? 0) + 1);
			}
			for (const [count, reached] of perMilestone) teasers.push({ kind: 'personMilestone', metric, count, people: reached });
		}

		const [first, second, third] = counts;
		if (second >= RACE_FROM && first - second <= 3) teasers.push({ kind: 'race', metric, gap: first - second });
		if (third >= RACE_FROM && first - third <= 5) teasers.push({ kind: 'topThree', metric, gap: first - third });
	}

	return { season: { year: season.year }, finished, teasers };
};
