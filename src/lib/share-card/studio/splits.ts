import type { Split } from '$lib/domain/insight';
import type { Drawing } from './art';
import { text } from './lettering';
import { contrast } from './model';

type Colors = { fg: string; muted: string; accent: string; light: boolean; paper?: string | null };
type C = CanvasRenderingContext2D;
const complete = (p: Split) => p.part >= 1;
function pace(seconds: number) {
	const s = Math.round(seconds);
	return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function distance(p: Split) {
	if (complete(p)) return String(p.km);
	const value = p.part.toFixed(p.part >= 0.995 ? 3 : 2);
	return value === '1.000' ? '<1' : '+' + value;
}

/** At ultra distances only, pool adjacent kilometres by elapsed time. Never pool
 * the fastest full kilometre or the last fraction, or drop the end of a run. */
function columns(parts: Split[], fastest: Split | undefined) {
	if (parts.length <= 200) return parts;
	const stride = Math.ceil(parts.length / 198);
	const out: Split[] = [];
	for (let i = 0; i < parts.length;) {
		const first = parts[i++];
		if (!complete(first) || first === fastest) {
			out.push(first);
			continue;
		}
		let count = 1,
			sum = first.pace;
		while (i < parts.length && count < stride && parts[i] !== fastest && complete(parts[i])) {
			sum += parts[i++].pace;
			count++;
		}
		out.push({ km: parts[i - 1].km, part: count, pace: sum / count });
	}
	return out;
}

// A faster pace goes up in both the chart and the indoor run sparkline.
// Keep a one-second fluctuation small and a steady pace centred.
export function paceOffset(seconds: number[]) {
	const min = Math.min(...seconds),
		max = Math.max(...seconds);
	const mid = (min + max) / 2;
	const spread = Math.max(30, 0.1 * mid, max - min);
	return (pace: number) => (0.7 * (mid - pace)) / spread;
}

/** Pure layout shared by card, thumbnail, transparent sticker and tests. */
export function splitLayout(parts: Split[], width: number) {
	if (!parts.length) return [];
	let fastest: Split | undefined;
	for (const p of parts) if (complete(p) && (!fastest || p.pace < fastest.pace)) fastest = p;
	const bars = columns(parts, fastest);
	const n = bars.length;
	const tail = n > 0 && !complete(bars[n - 1]);
	const dense = n > 9;
	const tailWidth = dense && tail ? width * 0.125 : 0;
	const step = Math.min(224, (width - tailWidth) / Math.max(1, n - (tailWidth ? 1 : 0)));
	const gap = Math.min(24, step * (dense ? 0.2 : 0.14));
	const bw = step - gap;
	const left = tailWidth ? 0 : Math.max(0, (width - n * step) / 2);
	const offset = paceOffset(bars.map((p) => p.pace));
	const tick = 5 * Math.max(1, Math.ceil(74 / (5 * step)));
	let lastLabel = -Infinity;
	return bars.map((p, i) => {
		const partial = !complete(p);
		const center = partial && tailWidth ? width - tailWidth / 2 : left + (i + 0.5) * step;
		const nextTick = i === 0 || p.km % tick < p.part;
		const last = i === n - 1;
		const end = tailWidth ? width - tailWidth / 2 : width - step / 2;
		const showTick = !dense || last || (nextTick && center - lastLabel >= 74 && end - center >= 94);
		if (showTick) lastLabel = center;
		return {
			km: p.km,
			center,
			bw,
			dense,
			partial,
			best: p === fastest,
			level: 0.65 + offset(p.pace),
			value: pace(p.pace),
			label: showTick ? (n === 1 ? distance(p).replace('+', '') : distance(p)) : ''
		};
	});
}

export function chart(
	c: C,
	o: Drawing,
	x: number,
	y: number,
	w: number,
	h: number,
	col: Colors,
	plain = false
) {
	if (h < 120 || !o.data.parts.length) return;
	const bars = splitLayout(o.data.parts, w);
	const { fg, muted, paper, light } = col;
	const accent = plain || (paper && contrast(col.accent, paper) < 4.5) ? fg : col.accent;
	const normal = light ? '#9daef4' : '#526188';
	const regular = plain || (paper && contrast(normal, paper) < 4.5) ? fg : normal;
	const { dense } = bars[0],
		best = bars.find((b) => b.best);
	const compact = h < 300;
	const unit = Math.min(w / 906, compact ? 0.82 : 1.15, h / 155);
	const mono = { font: 'mono', track: unit };
	const title = dense || h >= 245;
	const header = title ? Math.min(h * 0.28, 80 * unit) : 0;
	const axis = Math.min(h * 0.23, 57 * unit);
	const size = Math.min(h * 0.22, (bars.length < 6 ? 50 : 41) * unit);
	const bottom = y + h - axis;
	const room = h - header - axis - size - Math.min(17, 0.04 * h);

	c.save();
	if (title) {
		const base = y + Math.min(header * 0.72, 39 * unit);
		text(c, dense ? 'MIN / KM' : 'KM SPLITS', x, base, 32 * unit, fg, { ...mono, track: 2.5 * unit });
		if (dense && best) {
			const label = 'FASTEST  KM ' + best.km;
			const n = text(c, best.value, x + w, base, 48 * unit, accent, {
				align: 'right',
				track: -unit,
				max: w * 0.22
			});
			text(c, label, x + w - n - 22 * unit, base, 30 * unit, muted, { ...mono, align: 'right' });
		} else {
			text(c, 'MIN / KM', x + w, base, 30 * unit, muted, { ...mono, align: 'right' });
		}
	}

	for (const b of bars) {
		const color = b.best ? accent : regular;
		const center = x + b.center;
		const top = bottom - room * b.level;
		const radius = Math.min(b.bw * 0.35, 13 * unit);
		const left = center - b.bw / 2;
		c.beginPath();
		if (c.roundRect) c.roundRect(left, top, b.bw, bottom - top, [radius, radius, 2, 2]);
		else c.rect(left, top, b.bw, bottom - top);
		if (b.partial) {
			// An open bar identifies a fractional kilometre even in a one-color sticker.
			c.lineWidth = Math.min(5 * unit, b.bw * 0.24);
			c.strokeStyle = color;
			c.stroke();
		} else {
			c.fillStyle = color;
			c.globalAlpha = b.best ? 1 : plain ? 0.74 : regular === fg ? 1 : 0.86;
			c.fill();
			c.globalAlpha = 1;
		}
		if (!dense || b.partial) {
			text(c, b.value, center, top - Math.min(16, 0.04 * h), size, b.best ? accent : fg, {
				align: 'center',
				track: -unit,
				max: dense ? w * 0.115 : b.bw
			});
		} else if (b.best) {
			const r = Math.min(10 * unit, b.bw * 0.46, size * 0.28);
			c.beginPath();
			c.arc(center, top - size * 0.5, r, 0, 2 * Math.PI);
			c.fillStyle = accent;
			c.fill();
		}
		if (b.label) {
			if (b.best && !dense) {
				const r = Math.min(7 * unit, axis * 0.16);
				c.beginPath();
				c.arc(center - 23 * unit, y + h - 3 - Math.min(axis * 0.88, 32 * unit) * 0.36, r, 0, 2 * Math.PI);
				c.fillStyle = accent;
				c.fill();
			}
			const width = (b.label.length * 21 + 6) * unit;
			const pos = Math.max(x + width / 2, Math.min(x + w - width / 2, center));
			text(c, b.label, pos, y + h - 3, Math.min(axis * 0.88, 32 * unit), b.best ? accent : muted, {
				...mono,
				align: 'center',
				max: dense ? w * 0.115 : b.bw
			});
		}
	}
	c.restore();
}
