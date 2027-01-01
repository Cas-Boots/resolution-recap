import { exportAllData } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';

export const GET = endpoint({ allow: ['manager', 'backup'] }, () => {
	const day = new Date().toISOString().slice(0, 10);
	return new Response(JSON.stringify(exportAllData(), null, 2), {
		headers: {
			'Content-Type': 'application/json',
			'Content-Disposition': `attachment; filename="resolution-recap-backup-${day}.json"`
		}
	});
});
