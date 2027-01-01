import type { PageServerLoad } from './$types';
import { getRefreshTelemetryEvents } from '$lib/server/refreshTelemetry';
import { requireRole } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'admin');
	const limit = Number.parseInt(url.searchParams.get('limit') ?? '100', 10);
	return { events: getRefreshTelemetryEvents(limit) };
};
