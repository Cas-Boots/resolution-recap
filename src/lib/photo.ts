// Shrinks a picked photo in the browser. Re-encoding also strips metadata such as the GPS location.
const MAX_SIDE = 1280;
const MAX_BYTES = 300 * 1024; // stays below the server's 512 KB request limit once base64-encoded

/** Returns a base64 JPEG (without data: prefix); throws if the file is not a readable image. */
export async function compressPhoto(file: File): Promise<string> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		const canvas = document.createElement('canvas');
		for (let side = MAX_SIDE; side >= 320; side = Math.round(side * 0.75)) {
			const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
			canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
			canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
			const context = canvas.getContext('2d')!;
			context.fillStyle = '#fff';
			context.fillRect(0, 0, canvas.width, canvas.height);
			context.drawImage(image, 0, 0, canvas.width, canvas.height);
			for (const quality of [0.8, 0.65, 0.5]) {
				const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
				if (base64.length * 0.75 <= MAX_BYTES) return base64;
			}
		}
		throw new Error('Photo too large');
	} finally {
		URL.revokeObjectURL(url);
	}
}
