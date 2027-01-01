import { json } from '@sveltejs/kit';
import { createPerson, updatePerson } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';
import { PersonCreateSchema, PersonUpdateSchema } from '$lib/server/schemas';

export const POST = endpoint({ allow: ['tracker'], body: PersonCreateSchema }, ({ body }) =>
	json(createPerson(body.name, body.emoji), { status: 201 })
);

export const PUT = endpoint({ allow: ['tracker'], body: PersonUpdateSchema }, ({ body }) => {
	updatePerson(body.id, body.name, body.isActive ?? true, body.emoji);
	return { success: true };
});
