import { addCountryVisit, removeCountryVisit } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';
import { CountryCreateSchema, CountryDeleteQuery } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['manager'], body: CountryCreateSchema, season: true }, ({ body, season }) =>
	Response.json(addCountryVisit(season.id, body.personId, body.countryCode, body.countryName), { status: 201 })
);

export const DELETE = endpoint({ allow: ['manager'], query: CountryDeleteQuery, season: true }, ({ query, season }) => {
	removeCountryVisit(season.id, query.personId, query.countryCode);
	return { success: true };
});
