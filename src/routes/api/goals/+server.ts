import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { getAllMetrics, getGoalsForSeason, getGoal, setGoal, deleteGoal } from '$lib/server/db';
import type { Season } from '$lib/server/db';
import { goalsLocked, localDateString } from '$lib/seasonRules';
import { checkAuth, getSeasonOrError } from '$lib/server/handlers';
import { GoalCreateSchema } from '$lib/server/schemas';

/** After the first week an existing sporting goal is final, for everyone including the tracker. */
function goalIsFinal(season: Season, personId: number, metricId: number): boolean {
	const metric = getAllMetrics().find((m) => m.id === metricId);
	return metric?.name.toLowerCase() === 'sporting'
		&& goalsLocked(season.year, localDateString())
		&& getGoal(season.id, personId, metricId) !== undefined;
}

const goalFinalError = () => json({ error: 'Sporting goals can only be changed in the first week of the season' }, { status: 403 });

export const GET: RequestHandler = async ({ locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;

	const { season, error } = getSeasonOrError(locals);
	if (error) return error;

	const goals = getGoalsForSeason(season.id);
	return json(goals);
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;

	const { season, error } = getSeasonOrError(locals);
	if (error) return error;

	const parsed = v.safeParse(GoalCreateSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { personId, metricId, target } = parsed.output;

	if (locals.role === 'participant') {
		const isSporting = getAllMetrics().some((m) => m.id === metricId && m.name.toLowerCase() === 'sporting');
		if (personId !== locals.personId || !isSporting) {
			return json({ error: 'You can only set your own sporting goal' }, { status: 403 });
		}
	}
	if (goalIsFinal(season, personId, metricId)) return goalFinalError();

	const goal = setGoal(season.id, personId, metricId, target);
	return json(goal, { status: 201 });
};

export const DELETE: RequestHandler = async ({ url, locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;

	const { season, error } = getSeasonOrError(locals);
	if (error) return error;

	const personId = parseInt(url.searchParams.get('personId') || '0');
	const metricId = parseInt(url.searchParams.get('metricId') || '0');

	if (!personId || !metricId) {
		return json({ error: 'Missing required fields' }, { status: 400 });
	}

	if (goalIsFinal(season, personId, metricId)) return goalFinalError();
	deleteGoal(season.id, personId, metricId);
	return json({ success: true });
};
