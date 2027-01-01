import { json } from '@sveltejs/kit';
import { createMetric, updateMetric } from '$lib/server/db';
import { endpoint } from '$lib/server/endpoint';
import { MetricCreateSchema, MetricUpdateSchema } from '$lib/server/schemas';

export const POST = endpoint({ allow: ['manager'], body: MetricCreateSchema }, ({ body }) =>
	json(createMetric(body.name, body.emoji, body.name_nl), { status: 201 })
);

export const PUT = endpoint({ allow: ['manager'], body: MetricUpdateSchema }, ({ body }) => {
	updateMetric(body.id, body.name, body.isActive ?? true, body.emoji, body.name_nl);
	return { success: true };
});
