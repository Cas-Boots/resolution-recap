import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { compress } from './compress';

const page = '<p>taart</p>'.repeat(500);
const ask = (accept: string) => new Request('http://x/', { headers: { 'accept-encoding': accept } });
const answer = (body: BodyInit, type: string, length: number | null) =>
	new Response(body, { headers: { 'content-type': type, ...(length === null ? {} : { 'content-length': String(length) }) } });
const html = () => answer(page, 'text/html', page.length);

describe('compress', () => {
	it('compresses a page with what the browser knows', async () => {
		const br = await compress(ask('gzip, deflate, br'), html());
		expect(br.headers.get('content-encoding')).toBe('br');
		const bytes = Buffer.from(await br.arrayBuffer());
		expect(br.headers.get('content-length')).toBe(String(bytes.length));
		expect(brotliDecompressSync(bytes).toString()).toBe(page);

		const gzip = await compress(ask('gzip'), html());
		expect(gzip.headers.get('content-encoding')).toBe('gzip');
		expect(gunzipSync(Buffer.from(await gzip.arrayBuffer())).toString()).toBe(page);
	});

	it('leaves the page readable for who knows neither', async () => {
		const res = await compress(ask('identity'), html());
		expect(res.headers.get('content-encoding')).toBeNull();
		expect(res.headers.get('vary')).toBe('Accept-Encoding');
		expect(await res.text()).toBe(page);
	});

	it('keeps every cookie', async () => {
		const res = html();
		res.headers.append('set-cookie', 'a=1');
		res.headers.append('set-cookie', 'b=2');
		expect((await compress(ask('br'), res)).headers.getSetCookie()).toEqual(['a=1', 'b=2']);
	});

	it('does not touch photos, short answers and streams', async () => {
		for (const res of [answer(page, 'image/jpeg', page.length), answer('{}', 'application/json', 2), answer(page, 'text/html', null)]) {
			expect(await compress(ask('br'), res)).toBe(res);
		}
	});
});
