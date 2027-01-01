import type { RequestHandler } from './$types';
import { getActivePeople, getEntriesForSeason } from '$lib/server/db';
import { checkAuth, getSeasonOrError } from '$lib/server/handlers';
import { readPhoto } from '$lib/server/photos';
import { zipStream } from '$lib/server/zip';

// All photos of the season. They are not in the daily backup, so this is how to keep a copy.
export const GET: RequestHandler = async ({ locals }) => {
	const deny = checkAuth(locals, 'tracker');
	if (deny) return deny;
	const { season, error } = getSeasonOrError(locals);
	if (error) return error;

	const safe = (text: string) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
	const files = getEntriesForSeason(season.id).flatMap((e) =>
		e.photo ? [{ name: `${safe(e.person_name)}/${e.entry_date} ${safe(e.tags || e.metric_name)} ${e.id}.jpg`, date: e.entry_date, read: () => readPhoto(e.photo!) }] : []
	);
	for (const p of getActivePeople()) {
		if (p.photo) files.push({ name: `${safe(p.name)}/profielfoto.jpg`, date: `${season.year}-01-01`, read: () => readPhoto(p.photo!) });
	}
	return new Response(zipStream(files), {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Disposition': `attachment; filename="recap-${season.year}-fotos.zip"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
