import type { RunShape } from './types';

export interface Sample {
	ms: number;
	km: number;
	lat: number | null;
	lon: number | null;
	hr: number | null;
	/** 每分鐘幾步（兩腳合計）。 */
	cadence?: number | null;
	power?: number | null;
	elevation?: number | null;
}

/** 儲存相對路線和曲線時的資料格式版本。 */
export const SHAPE_VERSION = 2;

const RAD = Math.PI / 180;
const DAY = 86_400_000;

/** 當地那一天的日出與日落（NOAA 近似式，誤差約 1～2 分鐘）。極區沒有日出日落時回 null。 */
export function sunTimes(ms: number, lat: number, lon: number): { rise: number; set: number } | null {
	const midnight = Math.floor((ms + lon * 240_000) / DAY) * DAY;
	const year = new Date(midnight).getUTCFullYear();
	const g = ((2 * Math.PI) / 365) * ((midnight - Date.UTC(year, 0, 1)) / DAY + (12 - lon / 15 - 12) / 24);
	const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
	const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
	const c = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec);
	if (Math.abs(c) > 1) return null;
	const ha = Math.acos(c) / RAD;
	const at = (h: number) => midnight + (720 - 4 * (lon + h) - eq) * 60_000;
	return { rise: at(ha), set: at(-ha) };
}

const fill = (values: Array<number | null>): number[] => {
	let last = values.find((v) => v !== null) ?? 0;
	return values.map((v) => (v === null ? last : (last = v)));
};

interface Tally { sum: number[]; n: number[]; any: boolean }
const tally = (bins: number): Tally => ({ sum: new Array<number>(bins).fill(0), n: new Array<number>(bins).fill(0), any: false });
const add = (t: Tally, b: number, v: number) => { t.sum[b] += v; t.n[b]++; t.any = true; };
const means = (t: Tally, digits: number) => (t.any ? fill(t.sum.map((v, i) => (t.n[i] ? +(v / t.n[i]).toFixed(digits) : null))) : null);

/** 逐點紀錄 → 圖卡形狀。每個點只走過一次，讓它在 Workers 免費額度的 CPU 時間內跑得完。 */
export function buildRunShape(samples: Sample[], bins = 240, minSamples = 20): RunShape {
	const total = samples.at(-1)?.km ?? 0;
	if (samples.length < minSamples || total < 0.2) throw new Error('這趟的紀錄太短，畫不出圖');

	const cells = Math.min(900, Math.max(60, Math.round((total * 1000) / 12)));
	const cell = Array.from({ length: cells }, () => ({ x: 0, y: 0, km: 0, n: 0 }));
	const dist = new Array<number>(bins).fill(0), time = new Array<number>(bins).fill(0), hr = new Array<number>(bins).fill(0), hrN = new Array<number>(bins).fill(0);
	const extra = { cadence: tally(bins), power: tally(bins), elevation: tally(bins) };
	const origin = samples.find((s) => s.lat !== null && s.lon !== null);
	const kx = origin ? Math.cos(origin.lat! * RAD) * 111_320 : 0;
	const sun = origin ? sunTimes(samples[0].ms, origin.lat!, origin.lon!) : null;
	const start = samples[0].ms, end = samples.at(-1)!.ms;
	const during = (ms?: number) => ms !== undefined && ms > start && ms < end;
	let riseKm: number | null = null, setKm: number | null = null;

	for (let i = 0; i < samples.length; i++) {
		const s = samples[i], b = Math.min(bins - 1, Math.floor((s.km / total) * bins));
		if (s.hr) { hr[b] += s.hr; hrN[b]++; }
		// 停下來時步頻和功率是 0，不算進平均
		if (s.cadence) add(extra.cadence, b, s.cadence);
		if (s.power) add(extra.power, b, s.power);
		if (s.elevation !== null && s.elevation !== undefined) add(extra.elevation, b, s.elevation);
		if (s.lat !== null && s.lon !== null) {
			const c = cell[Math.min(cells - 1, Math.floor((s.km / total) * cells))];
			c.x += (s.lon - origin!.lon!) * kx; c.y -= (s.lat - origin!.lat!) * 110_574; c.km += s.km; c.n++;
		}
		if (i) {
			const p = samples[i - 1], dt = (s.ms - p.ms) / 1000, dd = (s.km - p.km) * 1000;
			// 停下來等紅燈的時間不算進配速
			if (dt > 0 && dt <= 10 && dd / dt > 0.5 && dd / dt < 12) { dist[b] += dd; time[b] += dt; }
		}
		if (riseKm === null && sun && s.ms >= sun.rise) riseKm = s.km;
		if (setKm === null && sun && s.ms >= sun.set) setKm = s.km;
	}

	const pts = cell.filter((c) => c.n).map((c) => [c.x / c.n, c.y / c.n, c.km / c.n]);
	let route: RunShape['route'] = [];
	if (pts.length > 1) {
		let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
		const m = Math.max(x1 - x0, y1 - y0) || 1;
		route = pts.map(([x, y, km]) => [+((x - x0) / m).toFixed(4), +((y - y0) / m).toFixed(4), +km.toFixed(3)]);
	}
	return {
		route,
		speed: fill(dist.map((d, i) => (time[i] ? +(d / time[i]).toFixed(3) : null))),
		heart: hrN.some(Boolean) ? fill(hr.map((h, i) => (hrN[i] ? Math.round(h / hrN[i]) : null))) : null,
		cadence: means(extra.cadence, 0),
		power: means(extra.power, 0),
		elevation: means(extra.elevation, 1),
		v: SHAPE_VERSION,
		km: +total.toFixed(3),
		startMs: start,
		endMs: end,
		sunrise: during(sun?.rise) ? { ms: sun!.rise, km: +riseKm!.toFixed(2) } : null,
		sunset: during(sun?.set) ? { ms: sun!.set, km: +setKm!.toFixed(2) } : null,
		daylight: sun ? start >= sun.rise && start < sun.set : true
	};
}
