import { createMetric, updateMetric } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';
import { MetricCreateSchema, MetricUpdateSchema } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['manager'], body: MetricCreateSchema }, ({ body }) =>
	Response.json(createMetric(body.name, body.emoji, body.name_nl), { status: 201 })
);

export const PUT = endpoint({ allow: ['manager'], body: MetricUpdateSchema }, ({ body }) => {
	updateMetric(body.id, body.name, body.isActive ?? true, body.emoji, body.name_nl);
	return { success: true };
});
