import {
	basics,
	hasRoute,
	isLightColor,
	labels,
	metricKeys,
	type Metric,
	type Ink,
	type CardData
} from './model';
import { canvas, png, release } from './io';
import { mark, ink, chart, colors, type Drawing } from './art';
import { lettering, fitColumns } from './lettering';

export const groups = { usual: '常用組合', single: '單一元素', custom: '自選組合' };
export type Group = keyof typeof groups;
export type StickerPreferences = {
	selected: Group;
	tone: Ink;
	useCardRoute: boolean;
	custom: Metric[];
	wantMap: boolean;
};
export type Spec = {
	id: string;
	title: string;
	keys?: Metric[];
	geo?: boolean;
};

function available(spec: Spec, data: CardData, caption: string) {
	if (spec.geo && !hasRoute(data)) return false;
	if (spec.keys?.some((key) => !data.values[key])) return false;
	if (spec.id === 'splits') return data.parts.length > 0;
	if (spec.id === 'note') return !!caption.trim();
	if (spec.id === 'date') return !!data.date;
	return spec.id === 'mark' || !!spec.geo || !!spec.keys?.length;
}

export function options(
	group: Group,
	data: CardData,
	caption: string,
	customKeys: Metric[],
	wantMap: boolean
): Spec[] {
	if (group === 'custom') {
		const keys = customKeys.filter((key) => data.values[key]);
		const geo = wantMap && hasRoute(data);
		return keys.length || geo ? [{ id: 'custom', title: '自選貼圖', keys, geo }] : [];
	}
	const route = { id: 'route', title: '路線', geo: true },
		bars = { id: 'splits', title: '分段配速' };
	const cards: Spec[] =
		group === 'usual'
			? [
					{ id: 'combo', title: '路線＋三項數據', keys: basics, geo: true },
					{ id: 'stats', title: '距離・配速・時間', keys: basics },
					route,
					bars
				]
			: [
					route,
					...metricKeys.map((key) => ({ id: key, title: labels[key][0], keys: [key] })),
					bars,
					{ id: 'mark', title: 'TRACE' },
					{ id: 'date', title: '日期' },
					{ id: 'note', title: '我的文字' }
				];
	return cards.filter((spec) => available(spec, data, caption));
}
export function stickerColor(tone: Ink) {
	return tone === 'white' ? '#ffffff' : tone === 'black' ? '#101114' : tone;
}
export const stickerClass = (tone: Ink) => (isLightColor(stickerColor(tone)) ? 'white' : 'black');

type C = CanvasRenderingContext2D;

/** Share column centres and baselines across equal rows. Let a long time borrow
 * space from shorter neighbours before reducing the size of the whole row. */
function stats(c: C, o: Drawing, rows: Metric[][], w: number, y: number, rowH: number) {
	const single = rows[0].length === 1;
	const cells = rows.map((row) =>
		row.map((key) => {
			const value = o.data.values[key];
			if (!value) throw new Error('缺少數據');
			const size = row.length === 1 ? 228 : row.length === 2 ? 160 : 128;
			const unit = single ? 61 : 46;
			return {
				number: lettering(c, value, size + 'px trgro, system-ui, sans-serif', -size * 0.04),
				unit: lettering(c, key === 'pace' ? 'MIN / KM' : labels[key][1], unit + 'px trmono, monospace', 1.6)
			};
		})
	);
	for (const [j, row] of cells.entries()) {
		const peers = cells.filter((r) => r.length === row.length);
		const gap = row.length === 2 ? 76 : 52;
		const room = w - 104 - gap * (row.length - 1);
		const widths = row.map((_, i) => Math.max(...peers.map((r) => r[i].number.width)));
		const units = row.map((_, i) => Math.max(...peers.map((r) => r[i].unit.width)));
		const { scale, widths: slots } = fitColumns(widths, units, room);
		const above = Math.max(...row.map((v) => v.number.above)) * scale;
		const below = Math.max(...row.map((v) => v.number.below)) * scale;
		const label = Math.max(...row.map((v) => v.unit.above));
		const pad = single ? 30 : 23;
		const base = y + j * rowH + (rowH + above - below - pad - label) / 2;
		let x = 52;
		row.forEach((cell, i) => {
			const width = slots[i];
			cell.number.draw(x + width / 2, base, scale);
			cell.unit.draw(x + width / 2, base + below + pad + label);
			x += width + gap;
		});
	}
}

export async function makeSticker(spec: Spec, o: Drawing, tone: Ink, styled = false): Promise<Blob> {
	if (!available(spec, o.data, o.caption)) throw new Error('沒有這項資料');
	const keys = spec.keys ?? [];
	const n = keys.length;
	const split = Math.floor(n / 2);
	const rows = n > 3 ? [keys.slice(0, split), keys.slice(split)] : n ? [keys] : [];
	const w = n === 1 && !spec.geo ? 820 : n === 2 && !spec.geo ? 932 : 1320;
	const rowH = n === 1 ? 258 : 210,
		geoH = spec.geo ? (n ? 586 : 955) : 0;
	const h =
		spec.id === 'mark'
			? 340
			: spec.id === 'date'
				? 257
				: spec.id === 'note'
					? 205
					: spec.id === 'splits'
						? 744
						: 110 + geoH + (n && spec.geo ? 52 : 0) + rows.length * rowH;
	const scale = 1.5,
		cv = canvas(w * scale, h * scale),
		c = cv.getContext('2d');
	try {
		if (!c) throw new Error('無法建立貼圖');
		c.scale(scale, scale);
		const col = stickerColor(tone);
		c.fillStyle = col;
		if (spec.id === 'mark') mark(c, w / 2, 51, 1184, col, true);
		if (spec.id === 'date' || spec.id === 'note') {
			const run =
				spec.id === 'date'
					? lettering(c, o.data.date, '168px trmono, monospace', 2)
					: lettering(c, o.caption.trim(), '112px system-ui, "PingFang TC", sans-serif', 0);
			const fit = Math.min(1, (w - 106) / run.width, (h - 52) / (run.above + run.below));
			run.draw(w / 2, (h + (run.above - run.below) * fit) / 2, fit);
		}
		if (spec.id === 'splits')
			chart(c, o, 60, 63, w - 114, 616, { fg: col, muted: col, accent: col, light: isLightColor(col) }, true);
		if (spec.geo) {
			const style = styled ? colors(o) : null;
			const color = style?.routeColor ?? col;
			ink(
				c,
				w / 2,
				57 + geoH / 2,
				n ? 772 : w - 124,
				geoH,
				color,
				o,
				21,
				color,
				style?.paper,
				styled ? 'styled' : true
			);
		}
		if (n) stats(c, o, rows, w, h - 55 - rows.length * rowH, rowH);
		return await png(cv);
	} finally {
		release(cv);
	}
}
