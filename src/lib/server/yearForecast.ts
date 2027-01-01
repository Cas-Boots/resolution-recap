import { forecastTotal, goalChance, paceForSure, type Progress } from '$lib/forecast';
import { daysInYear, localDateString, seasonDayOfYear } from '$lib/seasonRules';
import { getCountedEntries, getGoalsForSeason, getUsualPace, type Season } from './db';
import { sportingMetric } from './standings';

/** Days between two points of the forecast in the chart */
const STEP = 7;

/** One person's year so far and where it is heading. Only for that person and the tracker: the others never see it. */
export function getYearForecast(season: Season, person: { id: number; name: string }, now = new Date()) {
	const { year } = season;
	const metric = sportingMetric()?.id;
	const goal = getGoalsForSeason(season.id).find((g) => g.person_id === person.id && g.metric_id === metric)?.target;
	if (!goal || !localDateString(now).startsWith(`${year}-`)) return null;

	const today = seasonDayOfYear(year, now);
	const days = getCountedEntries(season.id)
		.filter((e) => e.person_id === person.id && e.metric_id === metric)
		.map((e) => seasonDayOfYear(year, new Date(`${e.entry_date}T12:00:00`)));
	const usual = getUsualPace(year, person.name);
	const progress: Progress = { count: days.length, dayOfYear: today, year, usual };
	const last = daysInYear(year);

	const ahead = [];
	for (let day = today; day < last; day += STEP) ahead.push(day);
	const sunday = today - ((now.getDay() + 6) % 7) - 1;
	return {
		year,
		goal,
		today,
		/** Day of the year of every workout, in order */
		days,
		course: [...ahead, last].map((day) => ({ day, ...(day === today ? { expected: days.length, low: days.length, high: days.length } : forecastTotal(progress, day)) })),
		chance: goalChance(progress, goal),
		/** On Sunday evening; null in the first week */
		chanceBefore: sunday > 0 ? goalChance({ ...progress, count: days.filter((d) => d <= sunday).length, dayOfYear: sunday }, goal) : null,
		perWeek: paceForSure(progress, goal)
	};
}

export type YearForecast = NonNullable<ReturnType<typeof getYearForecast>>;
