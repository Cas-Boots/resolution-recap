import { endpoint } from '$lib/server/endpoint';
import { addRefreshTelemetryEvent } from '$lib/server/refreshTelemetry';
import { TelemetrySchema } from '$lib/server/schemas';

/** How long refreshing the dashboard took, for /admin/telemetry. */
export const POST = endpoint({ allow: ['tracker', 'admin'], body: TelemetrySchema }, ({ body, locals, getClientAddress }) => {
	const role = locals.role === 'admin' ? 'admin' : 'tracker';
	addRefreshTelemetryEvent({ ...body, role, client: getClientAddress() });
	return { ok: true };
});
