import type { Drawing } from './art';
import { contrast, isLightColor } from './model';

type Paint = string | CanvasGradient;
type Point = [number, number];

// Select a distinct end hue. This is decorative, not a speed scale.
function gradientEnd(color: string, dark: boolean) {
	const red = parseInt(color.slice(1, 3), 16);
	const blue = parseInt(color.slice(5), 16);
	if (red > blue) return dark ? '#b7a2ff' : '#6038d5';
	return dark ? '#ff9263' : '#ec3c29';
}

/** Only the privacy-filtered path participates in bounds, stroke and endpoints. */
export function ink(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	height: number,
	col: string,
	o: Pick<Drawing, 'data' | 'routeStyle' | 'weight'>,
	weight = 19,
	point = col,
	paper: string | null = null,
	sticker: boolean | 'styled' = false
) {
	const route = o.data.shape?.route;
	if (!route?.length || height < 34 || w <= 0) return;
	const xs = route.map((p) => p[0]),
		ys = route.map((p) => p[1]),
		left = Math.min(...xs),
		top = Math.min(...ys);
	const dx = Math.max(...xs) - left,
		dy = Math.max(...ys) - top;
	if (!dx && !dy) return;

	// Reserve the same space at all weights so the GPS trace does not jump when edited.
	const base = Math.min(w / 810, height / 630) * weight,
		width = base * [0.62, 1, 1.48][o.weight],
		scale = Math.min((w - 4 * base) / dx, (height - 4 * base) / dy);
	const pos = ([u, v]: [number, number, number]): Point => [
		x + (u - left - dx / 2) * scale,
		y + (v - top - dy / 2) * scale
	];
	const start = pos(route[0]),
		end = pos(route[route.length - 1]);
	const stroke = (fill: Paint, size: number) => {
		c.strokeStyle = fill;
		c.lineWidth = width * size;
		c.stroke();
	};
	const dot = (at: Point, size: number, fill: Paint) => {
		c.beginPath();
		c.arc(...at, width * size, 0, 2 * Math.PI);
		c.fillStyle = fill;
		c.fill();
	};

	c.save();
	c.lineCap = 'round';
	c.lineJoin = 'round';
	c.beginPath();
	c.moveTo(...start);
	for (let i = 1; i < route.length; i++) c.lineTo(...pos(route[i]));

	// The sticker's chosen ink is independent of the card, including on a photo.
	if (sticker === true) {
		stroke(col, 1);
		dot(start, 0.97, col);
		dot(end, 0.94, col);
		c.restore();
		return;
	}

	let line: Paint = col;
	const gradient = o.routeStyle === 'gradient',
		outline = o.routeStyle === 'outline',
		endColor = gradient ? gradientEnd(col, !paper || !isLightColor(paper)) : col;
	if (gradient) {
		// The long axis also works for straight paths and loops with coincident endpoints.
		const half = (Math.max(dx, dy) * scale) / 2;
		const g =
			dx >= dy
				? c.createLinearGradient(x - half, y, x + half, y)
				: c.createLinearGradient(x, y + half, x, y - half);
		g.addColorStop(0, col);
		g.addColorStop(1, endColor);
		line = g;
	}
	const size = outline ? 1.63 : 1;
	if (sticker === 'styled') {
		// Cut real openings for the photo underneath the sticker. Never paint the card substrate.
		stroke(line, size);
		if (outline) {
			c.globalCompositeOperation = 'destination-out';
			stroke(col, 0.62);
			c.globalCompositeOperation = 'source-over';
		}
		dot(start, 1, line);
		c.globalCompositeOperation = 'destination-out';
		dot(start, 0.47, col);
		c.globalCompositeOperation = 'source-over';
		dot(end, 0.94, line);
		c.restore();
		return;
	}

	// Thin strokes and the two sides of an outline need extra separation on dark cards.
	const light = isLightColor(paper ?? col);
	const minContrast = light ? 3 : outline || o.weight === 0 ? 4.5 : 3.5;
	const guard = !paper || Math.min(contrast(col, paper), contrast(endColor, paper)) < minContrast;
	const edge = light ? '#161922' : '#ffffff';
	if (guard) {
		c.globalAlpha = paper ? 0.88 : 0.65;
		stroke(edge, size + 0.42);
		c.globalAlpha = 1;
	}
	stroke(line, size);
	if (outline) stroke(paper && !guard ? paper : edge, 0.62);
	if (guard) {
		dot(start, 1.22, edge);
		dot(end, 1.16, edge);
	}
	dot(start, 1, line);
	dot(start, 0.47, paper && !guard ? paper : edge);
	dot(end, 0.94, point);
	c.restore();
}
