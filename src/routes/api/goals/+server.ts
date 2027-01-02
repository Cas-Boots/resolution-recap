import { isSporting } from '#lib/metrics.ts';
import { goalsLocked, localDateString } from '#lib/seasonRules.ts';
import { deleteGoal, getActiveSeason, getGoal, getMetric, getSeasonById, setGoal, type Season } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { GoalCreateSchema, GoalDeleteQuery } from '#lib/server/schemas.ts';

const isSportingMetric = (metricId: number) => isSporting(getMetric(metricId)?.name);

/** After the first week an existing sporting goal is final, for everyone, managers included. */
function goalIsFinal(season: Season, personId: number, metricId: number): boolean {
	return isSportingMetric(metricId) && goalsLocked(season.year, localDateString()) && getGoal(season.id, personId, metricId) !== undefined;
}

const goalFinalError = () => problem(403, 'Sporting goals can only be changed in the first week of the season');

export const POST = endpoint({ allow: ['person', 'manager'], body: GoalCreateSchema, season: true }, ({ locals, body, season: viewed }) => {
	const { personId, metricId, target } = body;
	// On /log it is always the active season, also when a manager is looking at another one
	const season = body.seasonId ? getSeasonById(body.seasonId) : viewed;
	if (!season) return problem(400, 'Unknown season');
	if (!locals.isManager && (personId !== locals.personId || !isSportingMetric(metricId))) {
		return problem(403, 'You can only set your own sporting goal');
	}
	// A goal of another season would change a result that is already final. Managers can still correct one.
	if (!locals.isManager && season.id !== getActiveSeason()?.id) return problem(403, 'You can only set a goal for the current season');
	if (goalIsFinal(season, personId, metricId)) return goalFinalError();
	return Response.json(setGoal(season.id, personId, metricId, target), { status: 201 });
});

export const DELETE = endpoint({ allow: ['manager'], query: GoalDeleteQuery, season: true }, ({ query, season }) => {
	if (goalIsFinal(season, query.personId, query.metricId)) return goalFinalError();
	deleteGoal(season.id, query.personId, query.metricId);
	return { success: true };
});
