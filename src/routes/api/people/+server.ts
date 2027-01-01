import { json } from '@sveltejs/kit';
import { createPerson, setManager, updatePerson } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';
import { PersonCreateSchema, PersonUpdateSchema } from '$lib/server/schemas';

export const POST = endpoint({ allow: ['manager'], body: PersonCreateSchema }, ({ body }) =>
	json(createPerson(body.name, body.emoji), { status: 201 })
);

export const PUT = endpoint({ allow: ['manager'], body: PersonUpdateSchema }, ({ body }) => {
	updatePerson(body.id, body.name, body.isActive ?? true, body.emoji);
	if (body.isActive === false) setManager(body.id, false);
	return { success: true };
});
