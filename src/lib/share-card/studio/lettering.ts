type C = CanvasRenderingContext2D;

// Measure the visible glyphs, including primes and descenders. A long duration
// can shrink as a unit without changing the proportions of its digits.
export function lettering(c: C, value: string, font: string, spacing: number, slant = 0) {
	function prepare() {
		c.save();
		c.font = font;
		c.textBaseline = 'alphabetic';
		c.textAlign = 'left';
		if ('letterSpacing' in c) c.letterSpacing = spacing + 'px';
	}
	prepare();
	const m = c.measureText(value);
	c.restore();
	const above = m.actualBoundingBoxAscent,
		below = m.actualBoundingBoxDescent;
	const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + slant * (above + below);
	return {
		width,
		above,
		below,
		draw(x: number, baseline: number, scale = 1) {
			prepare();
			c.translate(x, baseline);
			c.transform(scale, 0, -slant * scale, scale, 0, 0);
			c.fillText(value, m.actualBoundingBoxLeft - width / 2 + slant * below, 0);
			c.restore();
		}
	};
}

type TextOptions = { font?: string; max?: number; align?: CanvasTextAlign; track?: number };
export function text(
	c: C,
	s: string,
	x: number,
	y: number,
	size: number,
	fill: string | CanvasGradient,
	opts: TextOptions = {}
) {
	const { font = 'gro', max = 3000, align = 'left', track = 0 } = opts;
	const family =
		font === 'ui' ? 'system-ui, "PingFang TC", sans-serif' : 'tr' + font + ', system-ui, sans-serif';
	const run = lettering(c, s, size + 'px ' + family, track);
	const scale = Math.min(1, max / Math.max(1, run.width));
	const w = run.width * scale;
	c.save();
	c.fillStyle = fill;
	run.draw(x + (align === 'center' ? 0 : align === 'right' ? -w / 2 : w / 2), y, scale);
	c.restore();
	return w;
}

// Leave room for every unit, then distribute unused width to all columns.
// A fixed short value (0 m) must not steal space from a long one (12:59:59).
export function fitColumns(values: number[], minimums: number[], room: number) {
	const total = (v: number[]) => v.reduce((sum, w) => sum + w, 0);
	let scale = 1;
	const slots = () => values.map((w, i) => Math.max(w * scale, minimums[i]));
	for (let i = 0; i < values.length; i++) {
		const deficit = total(slots()) - room;
		if (deficit <= 0) break;
		const adjustable = total(values.filter((w, i) => w * scale > minimums[i]));
		if (!adjustable) break;
		scale = Math.max(0, scale - deficit / adjustable);
	}
	const used = slots();
	const extra = (room - total(used)) / values.length;
	return { scale, widths: used.map((w) => w + extra) };
}
