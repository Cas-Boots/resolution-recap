import { json } from '@sveltejs/kit';
import { addCountryVisit, removeCountryVisit } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';
import { CountryCreateSchema, CountryDeleteQuery } from '$lib/server/schemas';

export const POST = endpoint({ allow: ['tracker'], body: CountryCreateSchema, season: true }, ({ body, season }) =>
	json(addCountryVisit(season.id, body.personId, body.countryCode, body.countryName), { status: 201 })
);

export const DELETE = endpoint({ allow: ['tracker'], query: CountryDeleteQuery, season: true }, ({ query, season }) => {
	removeCountryVisit(season.id, query.personId, query.countryCode);
	return { success: true };
});
