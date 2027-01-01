export type RefreshTelemetryEvent = {
	source: string;
	durationMs: number;
	success: boolean;
	period: 'today' | 'week' | 'month' | 'all';
	online: boolean;
	pendingOfflineCount: number;
	client: string;
	timestamp: string;
};

const MAX_EVENTS = 300;
const events: RefreshTelemetryEvent[] = [];

export function addRefreshTelemetryEvent(event: RefreshTelemetryEvent): void {
	events.unshift(event);
	if (events.length > MAX_EVENTS) {
		events.length = MAX_EVENTS;
	}
}

export function getRefreshTelemetryEvents(limit = 100): RefreshTelemetryEvent[] {
	const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(300, Math.floor(limit))) : 100;
	return events.slice(0, safeLimit);
}
