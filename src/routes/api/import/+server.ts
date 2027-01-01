import { importAllData } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { ImportQuery, ImportSchema } from '#lib/server/schemas.ts';

/** Puts a backup made by /api/export back. `?mode=replace` empties the tables first. */
export const POST = endpoint({ allow: ['manager', 'backup'], query: ImportQuery, body: ImportSchema }, ({ body, query }) => {
	if (!body.seasons?.length && !body.people?.length && !body.metrics?.length && !body.entries?.length) return problem(400, 'No data to import');

	const result = importAllData(body, query.mode);
	if (!result.success) return problem(500, 'Import failed', { details: result.errors });
	return { success: true, imported: result.imported, warnings: result.errors.length > 0 ? result.errors : undefined };
});
