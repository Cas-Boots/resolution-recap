import { backupDatabase } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';

/** The whole database, gzipped. scripts/verify-backup.py compares the row counts in the header. */
export const GET = endpoint({ allow: ['manager', 'backup'] }, async () => {
	const { file, rowCounts } = await backupDatabase();
	const day = new Date().toISOString().slice(0, 10);
	return new Response(new Uint8Array(file), {
		headers: {
			'Content-Type': 'application/gzip',
			'Content-Disposition': `attachment; filename="db-${day}.db.gz"`,
			'X-Backup-Row-Counts': Object.entries(rowCounts).map(([table, count]) => `${table}=${count}`).join(',')
		}
	});
});
