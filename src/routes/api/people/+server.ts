import { createPerson, setManager, updatePerson } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';
import { PersonCreateSchema, PersonUpdateSchema } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['manager'], body: PersonCreateSchema }, ({ body }) =>
	Response.json(createPerson(body.name, body.emoji), { status: 201 })
);

export const PUT = endpoint({ allow: ['manager'], body: PersonUpdateSchema }, ({ body }) => {
	updatePerson(body.id, body.name, body.isActive ?? true, body.emoji);
	if (body.isActive === false) setManager(body.id, false);
	return { success: true };
});
