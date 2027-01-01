import { json } from '@sveltejs/kit';
import { createSeason, getSeasonById, getSeasonByYear, setActiveSeason } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { SeasonCreateSchema, SeasonIdSchema } from '$lib/server/schemas';

export const POST = endpoint({ allow: ['manager'], body: SeasonCreateSchema }, ({ body }) => {
	if (getSeasonByYear(body.year)) return problem(409, 'This season already exists');
	return json(createSeason(body.year, body.name), { status: 201 });
});

/** Makes a season the active one, for everybody. */
export const PUT = endpoint({ allow: ['manager'], body: SeasonIdSchema }, ({ body }) => {
	// Without this check an unknown id would leave no season active at all
	if (!getSeasonById(body.id)) return problem(400, 'Unknown season');
	setActiveSeason(body.id);
	return { success: true };
});
