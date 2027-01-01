import { json } from '@sveltejs/kit';
import { readPhoto, readThumb } from './photos';

/** Answers with a photo; who may see it has been checked by the caller. `&small` gives a small square, `&medium` one for the feed. */
export async function sendPhoto(name: string, request: Request, url: URL): Promise<Response> {
	// A file never changes, so with its name in the URL the browser can keep it without asking again
	const size = url.searchParams.has('small') ? 'small' : url.searchParams.has('medium') ? 'medium' : null;
	const headers = { 'Cache-Control': url.searchParams.has('v') ? 'private, max-age=2592000, immutable' : 'private, no-cache', ETag: `"${name}${size ? `-${size}` : ''}"` };
	if (request.headers.get('if-none-match')?.includes(headers.ETag)) return new Response(null, { status: 304, headers });

	const thumb = size ? await readThumb(name, size) : null;
	const photo = thumb ?? readPhoto(name);
	if (!photo) return json({ error: 'Not found' }, { status: 404 });
	return new Response(new Uint8Array(photo), {
		headers: { ...headers, 'Content-Type': thumb ? 'image/webp' : 'image/jpeg', 'X-Content-Type-Options': 'nosniff' }
	});
}
