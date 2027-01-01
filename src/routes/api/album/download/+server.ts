import { getActivePeople, getAlbum } from '#lib/server/db/index.ts';
import { endpoint } from '#lib/server/endpoint.ts';
import { getPhotoSets, getSetPhotoNames } from '#lib/server/photoSets.ts';
import { readPhoto } from '#lib/server/photos.ts';
import { zipStream } from '#lib/server/zip.ts';

// The whole album. Photos are not in the daily backup, so this is also how to keep a copy.
export const GET = endpoint({ allow: ['person', 'manager'], season: true }, ({ locals, season }) => {
	// eslint-disable-next-line no-control-regex -- these are not allowed in a file name either
	const safe = (text: string) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
	const files = getAlbum(season.id, locals.isManager).flatMap((e) =>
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
});
