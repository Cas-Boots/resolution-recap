// Shrinks a picked photo in the browser. Re-encoding also strips metadata such as the GPS location.
const MAX_SIDE = 1280;
const MAX_BYTES = 300 * 1024; // stays below the server's 512 KB request limit once base64-encoded

/** Draws it smaller until it fits; returns a base64 JPEG (without data: prefix). */
export function shrink(source: CanvasImageSource, width: number, height: number): string {
	const canvas = document.createElement('canvas');
	for (let side = MAX_SIDE; side >= 320; side = Math.round(side * 0.75)) {
		const scale = Math.min(1, side / Math.max(width, height));
		canvas.width = Math.max(1, Math.round(width * scale));
		canvas.height = Math.max(1, Math.round(height * scale));
		const context = canvas.getContext('2d')!;
		context.fillStyle = '#fff';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.drawImage(source, 0, 0, canvas.width, canvas.height);
		for (const quality of [0.8, 0.65, 0.5]) {
			const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
			if (base64.length * 0.75 <= MAX_BYTES) return base64;
		}
	}
	throw new Error('Photo too large');
}

/** Returns a base64 JPEG (without data: prefix); throws if the file is not a readable image. */
export async function compressPhoto(file: File): Promise<string> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		return shrink(image, image.naturalWidth, image.naturalHeight);
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** The day a photo was taken (YYYY-MM-DD) according to its EXIF data, or null when it does not say. */
export async function photoDate(file: File): Promise<string | null> {
	try {
		const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
		if (view.getUint16(0) !== 0xffd8) return null;
		for (let at = 2; view.getUint8(at) === 0xff; at += 2 + view.getUint16(at + 2)) {
			// APP1 that starts with "Exif"
			if (view.getUint8(at + 1) !== 0xe1 || view.getUint32(at + 4) !== 0x45786966) continue;
			const tiff = at + 10;
			const little = view.getUint16(tiff) === 0x4949;
			const find = (directory: number, tag: number): number | null => {
				const count = view.getUint16(tiff + directory, little);
				for (let i = 0; i < count; i++) {
					const field = tiff + directory + 2 + i * 12;
					if (view.getUint16(field, little) === tag) return view.getUint32(field + 8, little);
				}
				return null;
			};
			const exif = find(view.getUint32(tiff + 4, little), 0x8769);
			const taken = exif === null ? null : find(exif, 0x9003); // DateTimeOriginal, "2027:01:03 18:20:11"
			if (taken === null) return null;
			const text = Array.from({ length: 10 }, (_, i) => String.fromCharCode(view.getUint8(tiff + taken + i))).join('');
			return /^\d{4}:\d\d:\d\d$/.test(text) ? text.replaceAll(':', '-') : null;
		}
	} catch {
		// Damaged or cut off: then the photo simply has no date
	}
	return null;
}

/** True when hardly anything can be seen on the photo (base64 JPEG). */
export async function photoIsDark(photo: string): Promise<boolean> {
	const image = new Image();
	image.src = `data:image/jpeg;base64,${photo}`;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 32;
	const context = canvas.getContext('2d')!;
	context.drawImage(image, 0, 0, 32, 32);
	const { data } = context.getImageData(0, 0, 32, 32);
	let light = 0;
	for (let i = 0; i < data.length; i += 4) light += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
	return light / 1024 < 28;
}
