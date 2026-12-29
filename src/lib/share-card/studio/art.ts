import {
	getBG,
	readableInk,
	paperColor,
	isLightColor,
	contrast,
	hasRoute,
	ratioHeight,
	visibleMetrics,
	type Settings,
	type CardData
} from './model';
import { ink } from './route';
import { chart, paceOffset } from './splits';
import { lettering, text } from './lettering';
import { stats } from './stats';
import { logoPaths } from './wordmark';
export { ink, chart };

type C = CanvasRenderingContext2D;
type Fill = string | CanvasGradient;
export type Hit = { key: string; x: number; y: number; w: number; h: number };
export type Images = { track: HTMLImageElement | null; sunset: HTMLImageElement | null };
export type Drawing = Settings & { data: CardData; photo: ImageBitmap | null; images: Images };
const rect = (c: C, x: number, y: number, w: number, h: number, f: Fill) => {
	c.fillStyle = f;
	c.fillRect(x, y, w, h);
};
function line(c: C, x: number, y: number, x2: number, y2: number, f: Fill, w = 2) {
	c.strokeStyle = f;
	c.lineWidth = w;
	c.beginPath();
	c.moveTo(x, y);
	c.lineTo(x2, y2);
	c.stroke();
}
function dot(c: C, x: number, y: number, r: number, f: Fill) {
	c.fillStyle = f;
	c.beginPath();
	c.arc(x, y, r, 0, 2 * Math.PI);
	c.fill();
}
let wordpaths: Path2D[] | undefined;
export function mark(c: C, x: number, y: number, w: number, color: string, middle = false) {
	c.save();
	c.translate(x - (middle ? w / 2 : 0), y);
	c.scale(w / 398, w / 398);
	c.transform(1, 0, -0.195, 1, 15.6, 0);
	c.fillStyle = color;
	for (const p of (wordpaths ??= logoPaths.map((d) => new Path2D(d)))) c.fill(p, 'evenodd');
	c.restore();
}
function spark(c: C, x: number, y: number, w: number, h: number, clr: string, dim: string, o: Drawing) {
	const parts = o.data.parts.map((p) => p.pace);
	if (parts.length < 2 || h < 110) return;
	const offset = paceOffset(parts);
	const a = parts.map<[number, number]>((s, i) => [
		x - w / 2 + w * (i / (parts.length - 1)),
		y - offset(s) * h
	]);
	for (let i = 0; i < 3; i++)
		line(c, x - w / 2, y + h * (i - 1) * 0.45, x + w / 2, y + h * (i - 1) * 0.45, dim, 1.5);
	c.beginPath();
	c.moveTo(...a[0]);
	for (let i = 1; i < a.length; i++) {
		const [ax, ay] = a[i - 1],
			[bx, by] = a[i];
		c.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by);
	}
	c.lineWidth = Math.min(15, h / 19);
	c.lineCap = 'round';
	c.strokeStyle = clr;
	c.stroke();
	dot(c, ...a[a.length - 1], Math.min(15, h / 18), clr);
}
export function colors(o: Drawing) {
	const mode = getBG(o),
		pic =
			mode === 'own'
				? o.photo
				: mode === 'track'
					? o.images.track
					: mode === 'sunset'
						? o.images.sunset
						: null;
	const paper = paperColor(o);
	const fill = paper ?? '#f6f5f0';
	const inkMode = readableInk(o);
	const light =
		inkMode === 'auto'
			? paper
				? !isLightColor(paper)
				: !!pic || mode === 'transparent'
			: inkMode === 'white';
	const fg =
		mode === 'solid' || mode === 'transparent'
			? light
				? '#ffffff'
				: '#000000'
			: light
				? o.style === 1
					? '#fff4e0'
					: '#fcfcfb'
				: '#17191b';
	const theme = [light ? '#ff734d' : '#f64b24', '#ff6335', fg, light ? '#aeff97' : '#178859'][o.style];
	const routeColor = o.accent === 'auto' ? (paper && contrast(theme, fill) < 2.5 ? fg : theme) : o.accent;
	// Preserve the selected stroke, but protect smaller labels and fine details.
	const accent = paper
		? contrast(routeColor, fill) < (light || o.style === 3 ? 4.5 : 3)
			? fg
			: routeColor
		: contrast(routeColor, light ? '#222222' : '#dddddd') < 3
			? fg
			: routeColor;
	return { paper, fill, light, fg, accent, routeColor, pic, mode };
}
function paint(c: C, o: Drawing, height: number) {
	const { paper, fill, light, fg, accent, routeColor, pic, mode } = colors(o);
	if (mode !== 'transparent') rect(c, 0, 0, 1080, height, fill);
	if (pic) {
		const w = pic.width,
			h = pic.height;
		const s = (Math.max(1080 / w, height / h) * o.zoom) / 100;
		// Keep the runner's face and the riverside path visible in shorter crops.
		// Preserve both ends of the focus slider and leave personal photos centred.
		const crop = (1920 - height) / 840;
		const anchor = mode === 'track' ? 0.5 - crop * 0.19 : mode === 'sunset' ? 0.5 + crop * 0.26 : 0.5;
		const focus = o.focus / 100 + (anchor - 0.5) * (1 - Math.abs(o.focus - 50) / 50);
		c.drawImage(pic, (1080 - w * s) / 2, (height - h * s) * focus, w * s, h * s);
		if (mode === 'sunset' && o.style === 2 && o.place === 'auto') {
			const shade = height * (1140 / 1920);
			const g = c.createLinearGradient(0, 0, 0, shade);
			g.addColorStop(0, '#0c1f4310');
			g.addColorStop(0.53, '#0e1b4129');
			g.addColorStop(0.8, '#07193f68');
			g.addColorStop(1, '#081e4500');
			rect(c, 0, 0, 1080, shade, g);
		}
		const standard =
			(mode === 'sunset' && o.style === 2 && o.place === 'auto') ||
			(mode === 'track' && o.style === 1 && o.place === 'auto');
		let a = standard ? (o.dark / 100) * 0.32 : 0.18 + o.dark / 120;
		rect(c, 0, 0, 1080, height, light ? `rgba(4,9,19,${a})` : `rgba(255,255,255,${Math.max(0.38, a)})`);
	} else if (mode === 'midnight' && o.bg === 'auto') {
		const g = c.createRadialGradient(1000, height * (1120 / 1920), 40, 835, height * 0.625, 1100);
		g.addColorStop(0, '#27335f');
		g.addColorStop(1, fill);
		rect(c, 0, 0, 1080, height, g);
	}
	const muted = mode === 'solid' || mode === 'transparent' ? fg : light ? '#e3e7ef' : '#414548',
		rule = light ? '#ffffff65' : '#1f252954';
	return { fg, muted, rule, accent, routeColor, light, pic: !!pic, paper, mode };
}

function photoShade(c: C, y: number, height: number, light: boolean, strong = false) {
	c.save();
	c.shadowColor = 'transparent';
	const g = c.createLinearGradient(0, y - 215, 0, y + height + 215);
	const rgb = light ? '6,12,26' : '255,255,255';
	g.addColorStop(0, 'rgba(' + rgb + ',0)');
	g.addColorStop(215 / (height + 430), 'rgba(' + rgb + (strong ? ',0.52)' : ',0.34)'));
	g.addColorStop((215 + height) / (height + 430), 'rgba(' + rgb + (strong ? ',0.52)' : ',0.42)'));
	g.addColorStop(1, 'rgba(' + rgb + ',0)');
	rect(c, 0, y - 215, 1080, height + 430, g);
	c.restore();
}

// Aspect comes only from the path remaining after privacy trimming.
function aspect(data: CardData) {
	const points = data.shape?.route;
	if (!points?.length) return 1;
	const xs = points.map((p) => p[0]),
		ys = points.map((p) => p[1]);
	const dx = Math.max(...xs) - Math.min(...xs);
	return dx ? (Math.max(...ys) - Math.min(...ys)) / dx : Infinity;
}

// Pack short details together. Long shoe names may use the space left by
// weather or other short fields, but never push a selected field off-canvas.
function detailRows(c: C, values: string[]) {
	if (!values.length) return [];
	const measure = (s: string) => lettering(c, s, '36px system-ui, "PingFang TC", sans-serif', 0).width;
	const gap = 48;
	const width = 900;
	const items = values.map((s) => ({ s, w: measure(s) }));
	const natural = (row: typeof items) => row.reduce((sum, v) => sum + v.w, gap * (row.length - 1));
	let rows = [items];
	if (items.length > 1 && natural(items) > width) {
		let best = Infinity;
		for (let i = 1; i < items.length; i++) {
			const pair = [items.slice(0, i), items.slice(i)];
			const widest = Math.max(...pair.map(natural));
			if (widest < best) {
				rows = pair;
				best = widest;
			}
		}
	}
	return rows.map((row) => {
		let room = width - (row.length - 1) * gap;
		const sorted = row.map((v) => v.w).sort((a, b) => a - b);
		let limit = room;
		for (const [i, w] of sorted.entries()) {
			limit = room / (row.length - i);
			if (w > limit) break;
			room -= w;
		}
		return row.map(({ s, w }) => {
			if (w <= limit) return { s, w };
			const chars = Array.from(s);
			let low = 0,
				high = chars.length;
			while (low < high) {
				const mid = Math.ceil((low + high) / 2);
				if (measure(chars.slice(0, mid).join('') + '…') <= limit) low = mid;
				else high = mid - 1;
			}
			const shortened = chars.slice(0, low).join('') + '…';
			return { s: shortened, w: measure(shortened) };
		});
	});
}

function footer(c: C, o: Drawing, col: ReturnType<typeof paint>, hits: Hit[] | null, end: number) {
	const values = o.details.map((key) => o.data.details?.[key]?.trim()).filter((v): v is string => !!v);
	const rows = detailRows(c, values);
	const caption = o.caption.trim();
	const base = end - 12;
	const captionH = caption ? (o.ratio === '9x16' && !rows.length ? 118 : 82) : 0;
	const detailH = rows.length ? rows.length * 52 + 32 : 0;
	if (col.pic && (caption || rows.length))
		photoShade(c, base - captionH - detailH + 55, captionH + detailH - 53, col.light, col.mode === 'own');
	if (caption) {
		text(c, caption, 540, base, 53, col.fg, { align: 'center', font: 'ui', max: 900 });
		hits?.push({ key: 'caption', x: 58, y: end - captionH + 12, w: 964, h: captionH });
	}
	end -= captionH;
	if (rows.length) {
		rows.forEach((row, i) => {
			const y = end - 10 - (rows.length - 1 - i) * 52;
			const width = row.reduce((sum, v) => sum + v.w, 48 * (row.length - 1));
			let x = (1080 - width) / 2;
			for (const [j, v] of row.entries()) {
				if (j) dot(c, x - 24, y - 12, 4, col.fg);
				text(c, v.s, x, y, 36, col.fg, { font: 'ui' });
				x += v.w + 48;
			}
		});
		hits?.push({ key: 'details', x: 58, y: end - detailH + 12, w: 964, h: detailH });
	}
	return end - detailH;
}

function compose(
	c: C,
	o: Drawing,
	col: ReturnType<typeof paint>,
	hits: Hit[] | null,
	top: number,
	end: number
) {
	const keys = visibleMetrics(o.metrics, o.data);
	const route = hasRoute(o.data);
	const day = o.style === 0,
		poster = o.style === 1,
		photo = o.style === 2,
		splits = o.style === 3;
	const hasGraphic = splits ? o.data.parts.length > 0 : !poster && (route || o.data.parts.length >= 2);
	const z = [0.8, 1, 1.14][o.size],
		auto = o.place === 'auto';
	const aspectRatio = day && route ? aspect(o.data) : 1;
	const tall = auto && aspectRatio > (o.ratio === '1x1' ? 1.5 : 2.2);
	const side = tall ? { left: 461, width: Math.min(543, 531 * z) } : null;
	const mutedAccent = side && col.paper && contrast(col.accent, col.paper) < 4.5;
	const room = end - top;
	const block = stats(c, o, keys, mutedAccent ? { ...col, accent: col.fg } : col, hits, side, room);
	const transparent = col.mode === 'transparent';
	const showStats = (y: number) => {
		if (col.pic && !(auto && poster && col.mode === 'track' && col.light && o.zoom === 100 && o.focus === 50))
			photoShade(c, y, block.height, col.light, col.mode === 'own');
		block.paint(y);
	};
	if (side) {
		const height = Math.min(room - 60, 1072 * z);
		const center = (top + end) / 2;
		showStats(center - block.height / 2);
		ink(c, 245, center, 341, height, col.routeColor, o, 39, col.fg, col.paper, transparent && 'styled');
		hits?.push({ key: 'route', x: 58, y: center - height / 2, w: 360, h: height });
		return;
	}
	if (!hasGraphic) {
		const y =
			o.place === 'bottom'
				? end - block.height
				: o.place === 'middle' || (auto && (!poster || !col.pic))
					? top + (room - block.height) / 2
					: top + 16;
		showStats(y);
		return;
	}
	const story = o.ratio === '9x16';
	const gap = story ? (photo ? 63 : splits ? 82 : 100) : photo ? 39 : splits ? 54 : 60;
	const width = photo ? 539 * z : Math.min(947, 882 * z);
	const maxHeight = splits
		? 878
		: photo
			? (keys.length > 3 ? 360 : 444) * z * (story ? 1 : o.ratio === '4x5' ? 0.82 : 0.64)
			: Math.min(935 * z, Math.max(288, width * aspectRatio + 78));
	// "Middle" anchors the numbers. The graph occupies the remaining half.
	const centered = o.place === 'middle' && !photo;
	const remaining = room - block.height;
	const height = Math.min(
		maxHeight,
		remaining - gap,
		centered ? Math.max(180, remaining / 2 - gap) : Infinity
	);
	const full = height + gap + block.height;
	const start =
		auto && day
			? top + (room - full) / 2
			: o.place === 'bottom'
				? end - full
				: o.place === 'middle'
					? Math.min(end - full, top + (room - (photo ? full : block.height)) / 2)
					: top + Math.min(18, room - full);
	const graphicFirst = photo || o.place === 'bottom' || (auto && day);
	const y = graphicFirst ? start : start + block.height + gap;
	const dataY = graphicFirst ? start + height + gap : start;
	showStats(dataY);
	if (splits) {
		if (col.pic) photoShade(c, y, height, col.light, true);
		const rule = graphicFirst ? y + height + gap / 2 : y - gap / 2;
		line(c, 86, rule, 994, rule, col.rule);
		chart(c, o, 86, y, 908, height, col);
		return;
	}
	const center = y + height / 2;
	if (route)
		ink(
			c,
			540,
			center,
			width,
			height,
			col.routeColor,
			o,
			photo ? 20 : 19,
			photo ? col.routeColor : col.fg,
			col.paper,
			transparent && 'styled'
		);
	else spark(c, 540, center, photo ? 702 : 840, height * 0.76, col.accent, col.rule, o);
	hits?.push({ key: 'route', x: 58, y, w: 964, h: height });
}

export function draw(cv: HTMLCanvasElement, o: Drawing, hits: Hit[] | null = null) {
	const c = cv.getContext('2d');
	if (!c || !visibleMetrics(o.metrics, o.data).length) throw new Error('資料不足，無法產生分享圖');
	const height = ratioHeight[o.ratio];
	const story = height === 1920;
	c.save();
	c.clearRect(0, 0, cv.width, cv.height);
	c.shadowColor = 'transparent';
	c.scale(cv.width / 1080, cv.height / height);
	c.imageSmoothingQuality = 'high';
	const col = paint(c, o, height);
	const date = o.date === 'auto' ? o.style !== 2 : o.date;
	const header = story ? 270 : height === 1350 ? 82 : 64;
	const top = o.brand || date ? header + (o.style === 1 ? 80 : story ? 108 : 94) : story ? 263 : header;
	if (col.pic) {
		if ((date || o.brand) && (col.mode === 'own' || !col.light))
			photoShade(c, header - 17, 75, col.light, true);
		c.shadowColor = '#0414273d';
		c.shadowBlur = 4;
		c.shadowOffsetY = 2;
	}
	if (o.brand) {
		const center = o.style === 2 && !date;
		mark(c, center ? 540 : 86, header, 199, col.fg, center);
	}
	if (date) text(c, o.data.date, 994, header + 34, 35, col.fg, { font: 'mono', align: 'right', track: 2.3 });
	const end = footer(c, o, col, hits, story ? 1668 : height - header);
	compose(c, o, col, hits, top, end);
	c.restore();
}
