import { getMedal } from '#lib/ranking.ts';
import { L } from '#lib/stores/locale.svelte.ts';
import type { RankRow } from './stats';

const WIDTH = 1080;
const MARGIN = 72;
const FIELD = '#0b5a3f';
const GOLD = '#f5c433';
const GOLD_INK = '#352602';

interface Ranking {
	title: string;
	caption: string;
	rows: RankRow[];
	cake: boolean;
}

/** Tally marks, five to a bundle, wrapped within maxWidth. Returns the height used. */
function drawTally(ctx: CanvasRenderingContext2D, count: number, x: number, y: number, maxWidth: number, size: number): number {
	const step = size * 1.45;
	const perRow = Math.max(1, Math.floor((maxWidth + size * 0.3) / step));
	ctx.lineWidth = size * 0.1;
	ctx.lineCap = 'round';
	const bundles = Math.ceil(count / 5);
	for (let i = 0; i < bundles; i++) {
		const left = x + (i % perRow) * step;
		const top = y + Math.floor(i / perRow) * size * 1.3;
		const marks = Math.min(5, count - i * 5);
		ctx.beginPath();
		for (let k = 0; k < Math.min(4, marks); k++) {
			const lean = ((i * 7 + k * 13) % 5) - 2;
			ctx.moveTo(left + size * (0.17 + k * 0.25) + lean, top);
			ctx.lineTo(left + size * (0.17 + k * 0.25) - lean, top + size);
		}
		if (marks === 5) {
			ctx.moveTo(left + size * 0.02, top + size * 0.75);
			ctx.lineTo(left + size * 1.1, top + size * 0.25);
		}
		ctx.stroke();
	}
	return Math.ceil(bundles / perRow) * size * 1.3;
}

async function drawRanking({ title, caption, rows, cake }: Ranking): Promise<HTMLCanvasElement> {
	// A canvas does not wait for web fonts by itself
	await Promise.all(['800 90px "Archivo Variable"', '600 40px "Archivo Variable"'].map((font) => document.fonts.load(font)));
	const font = (weight: number, size: number) => `${weight} ${size}px "Archivo Variable", system-ui, sans-serif`;

	const shown = rows.filter((r) => r.count > 0);
	const tallyWidth = WIDTH - MARGIN * 2 - 110;
	const sizeFor = (row: RankRow) => (row.rank === 1 ? 40 : 28);
	const tallyHeight = (row: RankRow) => {
		const step = sizeFor(row) * 1.45;
		const perRow = Math.floor((tallyWidth + sizeFor(row) * 0.3) / step);
		return Math.ceil(row.count / 5 / perRow) * sizeFor(row) * 1.3;
	};
	const heightOf = (row: RankRow) => (row.rank === 1 ? 190 + tallyHeight(row) : row.rank <= 3 ? 130 + tallyHeight(row) : 104);

	const canvas = document.createElement('canvas');
	canvas.width = WIDTH;
	canvas.height = Math.round(260 + shown.reduce((sum, row) => sum + heightOf(row), 0) + 40);
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas is not available');

	ctx.fillStyle = FIELD;
	ctx.fillRect(0, 0, WIDTH, canvas.height);
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = '#fff';
	ctx.font = font(800, 92);
	ctx.fillText(`${title} ${cake ? '🍰' : '🏃'}`, MARGIN, 130);
	ctx.font = font(600, 40);
	ctx.fillText(caption, MARGIN, 192);
	ctx.fillRect(0, 234, WIDTH, 6);

	let y = 240;
	for (const row of shown) {
		const height = heightOf(row);
		const first = row.rank === 1;
		if (first) {
			ctx.fillStyle = GOLD;
			ctx.fillRect(0, y, WIDTH, height);
		}
		const ink = first ? GOLD_INK : '#fff';
		const baseline = y + (first ? 112 : 72);
		ctx.fillStyle = ink;
		ctx.strokeStyle = ink;
		ctx.textAlign = 'left';
		ctx.font = font(800, first ? 76 : 48);
		ctx.fillText(getMedal(row.rank) || `${row.rank}`, MARGIN, baseline);
		ctx.font = font(first ? 800 : 600, first ? 76 : 48);
		ctx.fillText(`${row.emoji} ${row.name}`, MARGIN + 110, baseline, 560);
		ctx.textAlign = 'right';
		ctx.font = font(800, first ? 130 : 64);
		ctx.fillText(String(row.count), WIDTH - MARGIN, baseline + (first ? 18 : 6));
		if (row.rank <= 3) drawTally(ctx, row.count, MARGIN + 110, y + (first ? 156 : 104), tallyWidth, sizeFor(row));
		y += height;
	}
	return canvas;
}

/** Opens the share sheet, or downloads the image where sharing files is not possible. */
export async function shareRankingImage(ranking: Ranking): Promise<void> {
	const canvas = await drawRanking(ranking);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) throw new Error('Could not create the image');
	const file = new File([blob], `${L('stand', 'ranking')}.png`, { type: 'image/png' });

	if (navigator.canShare?.({ files: [file] })) {
		await navigator.share({ title: ranking.title, files: [file] });
		return;
	}
	const link = document.createElement('a');
	link.href = URL.createObjectURL(blob);
	link.download = file.name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
