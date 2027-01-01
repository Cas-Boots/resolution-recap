import type { PageServerLoad } from './$types';
import { getRefreshTelemetryEvents } from '#lib/server/refreshTelemetry.ts';
import { requireManager } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireManager(locals);
	const limit = Number.parseInt(url.searchParams.get('limit') ?? '100', 10);
	return { events: getRefreshTelemetryEvents(limit) };
};
