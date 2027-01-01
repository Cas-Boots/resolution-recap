import { endpoint } from '#lib/server/endpoint.ts';
import { addRefreshTelemetryEvent } from '#lib/server/refreshTelemetry.ts';
import { TelemetrySchema } from '#lib/server/schemas.ts';

/** How long refreshing the dashboard took, for /admin/telemetry. */
export const POST = endpoint({ allow: ['manager'], body: TelemetrySchema }, ({ body, getClientAddress }) => {
	addRefreshTelemetryEvent({ ...body, client: getClientAddress() });
	return { ok: true };
});
