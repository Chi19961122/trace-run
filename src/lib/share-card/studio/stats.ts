import type { Drawing, Hit } from './art';
import { labels, type Metric } from './model';
import { lettering, fitColumns } from './lettering';

type C = CanvasRenderingContext2D;
type Ink = { fg: string; accent: string };
type Block = { height: number; paint(y: number): void };
type Area = { left: number; width: number };

const unit = (key: Metric) => (key === 'pace' ? 'MIN / KM' : labels[key][1]);
const face = (size: number, font = 'gro') => size + 'px tr' + font + ',system-ui,sans-serif';

// Stack already measured groups; hit targets follow the final baselines.
function stack(blocks: Block[], gap: number): Block {
	return {
		height: blocks.reduce((h, b) => h + b.height, 0) + (blocks.length - 1) * gap,
		paint(y) {
			for (const block of blocks) {
				block.paint(y);
				y += block.height + gap;
			}
		}
	};
}

export function stats(
	c: C,
	o: Drawing,
	keys: Metric[],
	col: Ink,
	hits: Hit[] | null,
	side: Area | null,
	room: number
): Block {
	const poster = o.style === 1,
		photo = o.style === 2;
	// The runner's hairline in the track photo starts near y=830.
	const track = poster && o.place === 'auto' && (o.bg === 'track' || o.bg === 'auto');
	const compact = room < 930;
	const z = [0.8, 1, track && keys.length === 5 ? 1.04 : 1.14][o.size];
	const width = Math.min(934, (photo ? 842 : 902) * Math.min(z, 1.06));
	const full = side ?? { left: poster ? 86 : 540 - width / 2, width };
	const number = (key: Metric, size: number) =>
		lettering(
			c,
			o.data.values[key]!,
			face(size, poster ? 'tall' : 'gro'),
			size * (poster ? 0.006 : -0.044),
			poster ? 0.16 : 0
		);
	const hit = (key: Metric, x: number, y: number, w: number, h: number) => {
		hits?.push({ key: 'metric:' + key, x, y: y - 16, w, h: h + 32 });
	};

	// The unit shares the number's baseline. Size them as a single piece.
	function headline(key: Metric, size: number, area = full): Block {
		const value = number(key, size);
		const suffix = labels[key][2];
		const em = size * (poster || side ? 0.42 : key === 'kcal' ? 0.25 : 0.31);
		const tag = suffix
			? lettering(
					c,
					poster ? suffix.toUpperCase() : suffix,
					face(em, poster ? 'tall' : 'gro'),
					poster ? 0 : -0.032 * em,
					poster ? 0.16 : 0
				)
			: null;
		const natural = value.width + (tag ? size * (poster ? 0.016 : side ? 0.17 : 0.09) + tag.width : 0);
		const scale = Math.min(1, area.width / natural);
		const x = area.left + (poster || side ? 0 : (area.width - natural * scale) / 2);
		const height = (value.above + Math.max(value.below, tag?.below ?? 0)) * scale;
		return {
			height,
			paint(y) {
				const baseline = y + value.above * scale;
				c.fillStyle = col.fg;
				value.draw(x + (value.width * scale) / 2, baseline, scale);
				if (tag) {
					c.fillStyle = poster || side ? col.accent : col.fg;
					tag.draw(x + (natural - tag.width / 2) * scale, baseline, scale);
				}
				hit(key, area.left, y, area.width, height);
			}
		};
	}

	// Rows with the same column count share centres, even if the longest
	// duration sits next to a one-digit elevation gain.
	function grid(rows: Metric[][], size: number, gapY: number, primary = false, area = full): Block {
		const count = rows[0].length;
		const pair = count === 2,
			solo = count === 1;
		const gap = solo ? 0 : pair ? (primary ? 86 : 63) : 40;
		const labelSize = solo ? 38 : poster ? 34 : pair && primary ? 42 : 35;
		const cells = rows.map((row) =>
			row.map((key, i) => ({
				key,
				value: number(key, size * (primary && pair && i ? 0.87 : 1)),
				label: lettering(c, unit(key), face(labelSize, 'mono'), 1.95)
			}))
		);
		const widest = (f: 'value' | 'label') =>
			cells[0].map((_, i) => Math.max(...cells.map((row) => row[i][f].width)));
		const values = widest('value'),
			captions = widest('label');
		const available = area.width - (count - 1) * gap;
		const room =
			poster && pair && rows.length === 1
				? Math.min(
						available,
						values.reduce((sum, v, i) => sum + Math.max(v, captions[i]), 0)
					)
				: available;
		const { widths, scale } = fitColumns(values, captions, room);
		const above = Math.max(...cells.flat().map((cell) => cell.value.above)) * scale;
		const below = Math.max(...cells.flat().map((cell) => cell.value.below)) * scale;
		const labelHeight = Math.max(...cells.flat().map((cell) => cell.label.above));
		const height = above + below + labelHeight + (poster ? 16 : primary ? 25 : 20);
		return stack(
			cells.map((row) => ({
				height,
				paint(y: number) {
					let x = area.left;
					row.forEach((cell, i) => {
						const w = widths[i];
						if (i && !photo && pair && rows.length === 1) {
							const mid = x - gap / 2;
							const d = Math.min(17, above * 0.105);
							c.strokeStyle = col.accent;
							c.lineWidth = primary ? 9 : 6;
							c.beginPath();
							c.moveTo(mid + d, y + above * 0.14);
							c.lineTo(mid - d, y + above * 0.98);
							c.stroke();
						}
						const center =
							x + (poster && pair ? Math.max(cell.value.width * scale, cell.label.width) : w) / 2;
						const cx = (width: number) => (side ? x + width / 2 : center);
						c.fillStyle = col.fg;
						cell.value.draw(cx(cell.value.width * scale), y + above, scale);
						c.fillStyle = side ? col.accent : col.fg;
						cell.label.draw(cx(cell.label.width), y + height);
						hit(cell.key, x - gap / 2, y, w + gap, height);
						x += w + gap;
					});
				}
			})),
			gapY
		);
	}

	const n = keys.length;
	if (side) {
		const lead = grid([[keys[0]]], (n <= 3 ? 238 : 178) * z, 0, true);
		if (n === 1) return lead;
		const rest = grid(
			keys.slice(1).map((k) => [k]),
			(n === 2 ? 145 : n <= 4 ? 126 : 92) * z,
			n <= 4 ? 66 : 37
		);
		const column = stack([lead, rest], n <= 4 ? 96 : 48);
		if (column.height <= room - 8) return column;
		// Keep the tall route in its own column. Move secondary units onto
		// the number's baseline if the footer leaves too little vertical room.
		const scale = Math.min(z, room / 740);
		const first = grid([[keys[0]]], 211 * scale, 0, true);
		const body = keys.slice(1).map((k) => headline(k, (n > 4 ? 86 : 122) * scale));
		return stack([first, stack(body, n > 4 ? 26 : 40)], 47);
	}
	if (n === 1) return headline(keys[0], (poster ? 360 : photo ? 242 : compact ? 310 : 374) * z);
	if (n === 2) {
		if (poster) return stack([headline(keys[0], 252 * z), headline(keys[1], 151 * z)], 34);
		if (keys.every((k) => o.data.values[k]!.length <= 5))
			return grid([keys], (photo ? 165 : 221) * z, 0, true);
		return stack(
			[
				headline(keys[0], (photo ? 178 : compact ? 226 : 270) * z),
				headline(keys[1], (photo ? 115 : compact ? 139 : 172) * z)
			],
			compact ? 36 : 48
		);
	}
	if (photo || (poster && n === 6) || (compact && !poster && n >= 5)) {
		const cut = n <= 3 ? n : Math.floor(n / 2);
		const first = keys.slice(0, cut),
			rest = keys.slice(cut);
		const size = (poster ? 145 : cut === 2 ? 126 : 105) * z;
		if (!rest.length) return grid([first], size, 0);
		if (rest.length === cut) return grid([first, rest], size, poster ? 43 : 52);
		return stack([grid([first], size, 0), grid([rest], 98 * z, 0)], 46);
	}
	const lead = headline(keys[0], (poster ? (n === 5 ? 169 : 245) : compact ? 232 : n <= 4 ? 314 : 241) * z);
	const rest = keys.slice(1);
	const tail =
		n === 6
			? stack([grid([rest.slice(0, 2)], 117 * z, 0), grid([rest.slice(2)], 86 * z, 0)], 46)
			: n === 5
				? grid(
						[rest.slice(0, 2), rest.slice(2)],
						(poster ? 83 : 105) * z,
						poster ? 24 : 49,
						false,
						poster ? { left: 86, width: Math.min(full.width, 664 * z) } : full
					)
				: grid(
						[rest],
						(poster ? 110 : n === 3 ? 133 : 103) * z,
						0,
						false,
						poster && n === 3 ? { left: 86, width: Math.min(full.width, 805 * z) } : full
					);
	return stack([lead, tail], poster ? 33 : compact ? 45 : 76);
}
