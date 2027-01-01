import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const gz = promisify(gzip);
const MIN_BYTES = 1024;

/**
 * Compresses pages and JSON. The adapter only does this for files from the build, and the proxy does not do it either.
 * A response without a length is still being made (streaming), so that one is left alone.
 */
export async function compress(request: Request, response: Response): Promise<Response> {
	const { headers } = response;
	if (response.status !== 200 || !response.body || headers.has('content-encoding')) return response;
	if (!/^(text\/|application\/json)/.test(headers.get('content-type') ?? '') || Number(headers.get('content-length') ?? 0) < MIN_BYTES) return response;

	const accepts = request.headers.get('accept-encoding') ?? '';
	const encoding = /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : null;
	const changed = new Headers(headers);
	changed.append('vary', 'Accept-Encoding');
	if (!encoding) return new Response(response.body, { status: 200, headers: changed });

	const bytes = Buffer.from(await response.arrayBuffer());
	// Level 5: nearly as small as the highest level, in a few milliseconds
	const small = encoding === 'br' ? await brotli(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }) : await gz(bytes);
	changed.set('content-encoding', encoding);
	changed.set('content-length', String(small.length));
	return new Response(new Uint8Array(small), { status: 200, headers: changed });
}
