// What somebody puts on a photo before posting it. Everything is kept apart from the photo until it is
// posted, in shares of the photo's size, so the screen and the final picture look the same.
import { shrink } from '$lib/photo';

export interface Item {
	id: number;
	/** Lines as they are drawn; already wrapped */
	lines: string[];
	/** emoji: large and bare; the others are text */
	/** As typed, without the wrapping */
	text: string;
	look: 'emoji' | 'plain' | 'neon' | 'box' | 'bar';
	/** An emoji with a picture of our own: what it stands for (a sport, or `cake`), and the URL. `text` is its name */
	sticker?: { tag: string; src: string };
	color: string;
	/** Centre, 0 to 1 */
	x: number;
	y: number;
	scale: number;
	/** Degrees */
	angle: number;
}

export interface Stroke {
	color: string;
	/** Share of the photo's width */
	size: number;
	points: [number, number][];
}

export interface Edits {
	filter: number;
	items: Item[];
	strokes: Stroke[];
}

export const noEdits = (): Edits => ({ filter: 0, items: [], strokes: [] });

export const COLORS = ['#ffffff', '#101a15', '#f5c433', '#e8452c', '#d4497a', '#2f7de1', '#19a86b'];

/** Text that stays readable on a box of this colour */
export const inkOn = (color: string) => (color === '#ffffff' || color === '#f5c433' ? '#101a15' : '#ffffff');

// Sizes as a share of the photo's width
export const TEXT_SIZE = 0.075;
export const EMOJI_SIZE = 0.2;
/** Blur of the shadow under our own stickers, in their own size */
export const STICKER_SHADOW = 0.06;
export const LINE_HEIGHT = 1.25;
export const STROKES = [0.007, 0.014, 0.035];
/** Glow around neon text, in text sizes */
export const GLOW = 0.35;
export const FONT = '"Archivo Variable", system-ui, sans-serif';

/** Rows of [red, green, blue, constant]. Not ctx.filter, because Safari on iPhone does not have that. */
type Matrix = [number, number, number, number, number, number, number, number, number, number, number, number];

function saturation(s: number, contrast = 1): Matrix {
	const [r, g, b] = [0.299 * (1 - s), 0.587 * (1 - s), 0.114 * (1 - s)];
	const shift = 128 * (1 - contrast);
	return [r + s, g, b, shift, r, g + s, b, shift, r, g, b + s, shift].map((n, i) => (i % 4 === 3 ? n : n * contrast)) as Matrix;
}

export const FILTERS: { nl: string; en: string; matrix: Matrix | null }[] = [
	{ nl: 'Gewoon', en: 'Normal', matrix: null },
	{ nl: 'Fel', en: 'Vivid', matrix: saturation(1.5, 1.12) },
	{ nl: 'Warm', en: 'Warm', matrix: [1.12, 0.05, 0, 8, 0, 1.03, 0, 4, 0, 0, 0.82, 0] },
	{ nl: 'Koel', en: 'Cool', matrix: [0.86, 0, 0, 0, 0, 1, 0.04, 3, 0, 0.05, 1.14, 10] },
	{ nl: 'Zwart-wit', en: 'Black & white', matrix: saturation(0, 1.15) },
	{ nl: 'Retro', en: 'Retro', matrix: [0.48, 0.55, 0.14, 22, 0.3, 0.6, 0.12, 14, 0.22, 0.42, 0.24, 20] },
	{ nl: 'Neon', en: 'Neon', matrix: [1.35, -0.1, 0.25, -12, -0.15, 1, 0.1, -14, 0.2, 0.05, 1.45, 6] }
];

export async function loadPhoto(photo: string): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = `data:image/jpeg;base64,${photo}`;
	await image.decode();
	return image;
}

/** Fills the canvas with the photo in this filter. */
export function drawPhoto(canvas: HTMLCanvasElement, image: HTMLImageElement, filter: number): void {
	const context = canvas.getContext('2d')!;
	// Like object-fit: cover, for the small square previews
	const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
	const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
	context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);

	const m = FILTERS[filter]?.matrix;
	if (!m) return;
	const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
	const d = pixels.data; // clamps to 0-255 by itself
	for (let i = 0; i < d.length; i += 4) {
		const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
		d[i] = m[0] * r + m[1] * g + m[2] * b + m[3];
		d[i + 1] = m[4] * r + m[5] * g + m[6] * b + m[7];
		d[i + 2] = m[8] * r + m[9] * g + m[10] * b + m[11];
	}
	context.putImageData(pixels, 0, 0);
}

export function drawStrokes(canvas: HTMLCanvasElement, strokes: Stroke[]): void {
	const context = canvas.getContext('2d')!;
	const { width, height } = canvas;
	context.lineCap = context.lineJoin = 'round';
	for (const { color, size, points } of strokes) {
		context.lineWidth = size * width;
		context.strokeStyle = color;
		context.beginPath();
		context.moveTo(points[0][0] * width, points[0][1] * height);
		// A dot is a line to the same place
		for (const [x, y] of points.length > 1 ? points.slice(1) : points) context.lineTo(x * width, y * height);
		context.stroke();
	}
}

const measure = (context: CanvasRenderingContext2D, lines: string[]) => Math.max(...lines.map((line) => context.measureText(line).width));

/** Breaks text so it fits on the photo at its normal size. */
export function wrapText(text: string): string[] {
	const context = document.createElement('canvas').getContext('2d')!;
	context.font = `800 100px ${FONT}`;
	const max = (100 / TEXT_SIZE) * 0.86;
	const lines: string[] = [];
	for (const paragraph of text.trim().split('\n')) {
		let line = '';
		for (let word of paragraph.split(/\s+/)) {
			if (line && context.measureText(`${line} ${word}`).width > max) {
				lines.push(line);
				line = '';
			}
			// One endless word
			while (context.measureText(word).width > max) {
				let cut = word.length - 1;
				while (context.measureText(word.slice(0, cut)).width > max) cut--;
				lines.push(word.slice(0, cut));
				word = word.slice(cut);
			}
			line = line ? `${line} ${word}` : word;
		}
		lines.push(line);
	}
	return lines;
}

async function drawItem(context: CanvasRenderingContext2D, item: Item, width: number, height: number): Promise<void> {
	const picture = new Image();
	if (item.sticker) {
		picture.src = item.sticker.src;
		await picture.decode();
	}
	const size = (item.look === 'emoji' ? EMOJI_SIZE : TEXT_SIZE) * width * item.scale;
	const line = size * LINE_HEIGHT;
	context.save();
	context.translate(item.x * width, item.y * height);
	context.rotate((item.angle * Math.PI) / 180);
	context.font = `800 ${size}px ${FONT}`;
	context.textAlign = 'center';
	context.textBaseline = 'middle';

	if (item.sticker) {
		context.shadowColor = 'rgb(0 0 0 / 0.45)';
		context.shadowBlur = size * STICKER_SHADOW;
		context.drawImage(picture, -size / 2, -size / 2, size, size);
		context.restore();
		return;
	}

	const tall = item.lines.length * line;
	if (item.look === 'box') {
		const wide = measure(context, item.lines) + size * 0.9;
		context.fillStyle = item.color;
		context.beginPath();
		context.roundRect(-wide / 2, -tall / 2 - size * 0.15, wide, tall + size * 0.3, size * 0.3);
		context.fill();
	} else if (item.look === 'bar') {
		context.fillStyle = 'rgb(0 0 0 / 0.55)';
		context.fillRect(-width * 2, -tall / 2 - size * 0.15, width * 4, tall + size * 0.3);
	} else if (item.look === 'plain') {
		context.shadowColor = item.color === '#101a15' ? 'rgb(255 255 255 / 0.7)' : 'rgb(0 0 0 / 0.7)';
		context.shadowBlur = size * 0.2;
	}
	const write = () => item.lines.forEach((text, i) => context.fillText(text, 0, (i - (item.lines.length - 1) / 2) * line));
	context.fillStyle = item.look === 'box' ? inkOn(item.color) : item.look === 'neon' ? '#ffffff' : item.color;
	if (item.look === 'neon') {
		context.shadowColor = item.color;
		context.shadowBlur = size * GLOW;
		write(); // the glow twice, so it is bright
		write();
	}
	write();
	context.restore();
}

/** The picture as it will be posted (base64 JPEG). */
export async function renderPhoto(photo: string, edits: Edits): Promise<string> {
	if (edits.filter === 0 && edits.items.length === 0 && edits.strokes.length === 0) return photo;
	const image = await loadPhoto(photo);
	await document.fonts.load(`800 40px ${FONT}`);
	const canvas = document.createElement('canvas');
	canvas.width = image.naturalWidth;
	canvas.height = image.naturalHeight;
	drawPhoto(canvas, image, edits.filter);
	drawStrokes(canvas, edits.strokes);
	const context = canvas.getContext('2d')!;
	for (const item of edits.items) await drawItem(context, item, canvas.width, canvas.height);
	return shrink(canvas, canvas.width, canvas.height);
}

/** All text on the photo, for the notification and for who cannot see the picture. */
export function textOf(edits: Edits, max: number): string {
	const text = edits.items.filter((i) => i.look !== 'emoji').map((i) => i.text.replace(/\s+/g, ' ')).join(' ').trim();
	if (text.length <= max) return text;
	const characters = [...text]; // whole ones, so an emoji is never cut in half
	while (characters.join('').length > max - 1) characters.pop();
	return `${characters.join('').trimEnd()}…`;
}
