import type { RequestHandler } from './$types';
import { getActivePeople, getAlbum } from '$lib/server/db';
import { checkAuth, getSeasonOrError } from '$lib/server/handlers';
import { getPhotoSets, getSetPhotoNames } from '$lib/server/photoSets';
import { readPhoto } from '$lib/server/photos';
import { zipStream } from '$lib/server/zip';

// The whole album. Photos are not in the daily backup, so this is also how to keep a copy.
export const GET: RequestHandler = async ({ locals }) => {
	const deny = checkAuth(locals, 'tracker', 'participant');
	if (deny) return deny;
	const { season, error } = getSeasonOrError(locals);
	if (error) return error;

	const safe = (text: string) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
	const files = getAlbum(season.id, locals.role === 'tracker').flatMap((e) =>
		e.photos.map((photo, i) => ({
			name: `${safe(e.person_name)}/${e.entry_date} ${safe(e.tags || e.metric_name)} ${e.id}${i ? `-${i + 1}` : ''}.jpg`,
			date: e.entry_date,
			read: () => readPhoto(photo)
		}))
	);
	for (const set of getPhotoSets(season.id, locals)) {
		getSetPhotoNames(set.id).forEach((photo, i) =>
			files.push({ name: `${set.takenOn} ${safe(set.title)} ${set.id}/${String(i + 1).padStart(3, '0')}.jpg`, date: set.takenOn, read: () => readPhoto(photo) })
		);
	}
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
