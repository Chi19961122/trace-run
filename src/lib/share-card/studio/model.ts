import { splits, type Split } from '$lib/domain/insight';
import type { Run, RunShape } from '$lib/domain/types';
import { TRIM_KM, trimRoute, formatClock } from '../horizon-card';
import { deriveWeeklyAccumulation } from '../derive';

export const detailLabels = {
	workoutType: '類型',
	shoe: '跑鞋',
	weather: '天氣',
	effort: '體感',
	weeklyKm: '本週累積'
};
export type Detail = keyof typeof detailLabels;
export const ratioHeight = { '9x16': 1920, '4x5': 1350, '1x1': 1080 } as const;

const workoutTypeLabels = {
	easy: 'EASY RUN', recovery: 'RECOVERY', long: 'LONG RUN',
	tempo: 'TEMPO RUN', interval: 'INTERVALS', race: 'RACE DAY'
};
const effortLabels = { easy: 'EASY', normal: 'STEADY', hard: 'HARD' };
const weatherLabels = { sunny: 'SUNNY', cloudy: 'CLOUDY', rainy: 'RAINY', windy: 'WINDY', indoor: 'INDOOR' };

export function cardDetails(run: Run, runs: Run[], shoe?: string): Partial<Record<Detail, string>> {
	const meters = deriveWeeklyAccumulation(runs, run.date).actualMeters;
	const condition = run.weather ? weatherLabels[run.weather] : '';
	const temperature = Number.isFinite(run.temperatureC) ? `${run.temperatureC}°C` : '';
	return {
		workoutType: run.workoutType ? workoutTypeLabels[run.workoutType] : undefined,
		shoe: shoe?.trim() || undefined,
		weather: [condition, temperature].filter(Boolean).join(' ') || undefined,
		effort: run.perceivedEffort ? effortLabels[run.perceivedEffort] : undefined,
		weeklyKm: meters > 0 && Number.isFinite(meters) ? `WEEK ${(meters / 1000).toFixed(1)} KM` : undefined
	};
}

export const labels = {
	distance: ['距離', 'KM', 'km'],
	pace: ['配速', 'PACE /KM', '/km'],
	time: ['時間', 'TIME', ''],
	hr: ['心率', 'BPM', 'bpm'],
	cadence: ['步頻', 'SPM', 'spm'],
	power: ['功率', 'WATTS', 'W'],
	climb: ['爬升', 'GAIN · M', 'm'],
	kcal: ['熱量', 'KCAL', 'kcal']
} as const;
export type Metric = keyof typeof labels;
export const metricKeys = Object.keys(labels) as Metric[];
export const basics: Metric[] = ['distance', 'pace', 'time'];
export const palettes = ['#f54b25', '#2463dc', '#673cc7', '#197569', '#c92468'];
export const titles = ['路線', '海報', '照片', '分段'];
export const backgrounds = {
	auto: '原版',
	paper: '米白',
	midnight: '午夜',
	mint: '薄荷',
	blush: '杏桃',
	track: '跑道',
	sunset: '河畔'
};
export type Privacy = 'cut' | 'off' | 'full';
export type Ink = 'white' | 'black' | `#${string}`;
function luminance(hex: string) {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
	const x = luminance(a),
		y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// Pick the higher WCAG contrast of black and white.
export const isLightColor = (hex: string) => luminance(hex) + 0.05 >= Math.sqrt(0.0525);

export type Settings = {
	style: number;
	ratio: keyof typeof ratioHeight;
	details: Detail[];
	metrics: Metric[];
	privacy: Privacy;
	bg: keyof typeof backgrounds | 'own' | 'solid' | 'transparent';
	solid: string;
	routeStyle: 'solid' | 'outline' | 'gradient';
	weight: 0 | 1 | 2;
	accent: string;
	size: number;
	place: 'auto' | 'top' | 'middle' | 'bottom';
	ink: 'auto' | 'white' | 'black';
	dark: number;
	focus: number;
	zoom: number;
	caption: string;
	date: 'auto' | boolean;
	brand: boolean;
};
export function defaults(source: Run['source'] = 'file'): Settings {
	return {
		style: source === 'manual' ? 1 : 0,
		ratio: '9x16',
		details: [],
		metrics: [...basics],
		privacy: 'cut',
		bg: 'auto',
		solid: '#f6f5f0',
		routeStyle: 'solid',
		weight: 1,
		accent: 'auto',
		size: 1,
		place: 'auto',
		ink: 'auto',
		dark: 16,
		caption: '',
		date: 'auto',
		brand: true,
		focus: 50,
		zoom: 100
	};
}
export const backgroundColors = {
	paper: '#f6f5f0',
	mint: '#deede5',
	blush: '#ffe2d8',
	midnight: '#131624'
};
export const getBG = (o: Settings) =>
	o.bg === 'auto' ? ['paper', 'track', 'sunset', 'midnight'][o.style] : o.bg;

export function paperColor(o: Settings) {
	const mode = getBG(o);
	if (mode === 'solid') return o.solid;
	return Object.hasOwn(backgroundColors, mode)
		? backgroundColors[mode as keyof typeof backgroundColors]
		: null;
}
export function readableInk(o: Settings): Settings['ink'] {
	const paper = paperColor(o);
	if (o.ink === 'auto' || !paper) return o.ink;
	return contrast(o.ink === 'black' ? '#000000' : '#ffffff', paper) >= 4.5 ? o.ink : 'auto';
}

export interface CardData {
	details?: Partial<Record<Detail, string>>;
	date: string;
	values: Partial<Record<Metric, string>>;
	parts: Split[];
	shape: RunShape | null;
	hasGps: boolean;
	cutMeters: number;
}
const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** 唯一能接觸原路線的轉換。卡片、縮圖和貼圖只接收裁過的相對座標。 */
export function cardData(run: Run, shape: RunShape | undefined, privacy: Privacy): CardData {
	const [year, month, day] = run.date.split('-');
	const km = run.distanceMeters / 1000,
		sec = run.durationSeconds;
	const values: CardData['values'] = {};
	if (Number.isFinite(km) && km > 0) values.distance = km.toFixed(2);
	if (Number.isFinite(sec) && sec > 0) values.time = formatClock(sec);
	if (values.distance && values.time && Number.isFinite(sec / km)) {
		const pace = Math.round(sec / km);
		values.pace = `${Math.floor(pace / 60)}′${String(pace % 60).padStart(2, '0')}″`;
	}
	const extras = {
		hr: run.avgHr,
		cadence: run.cadence,
		power: run.power,
		climb: run.ascentMeters,
		kcal: run.calories
	};
	for (const k of Object.keys(extras) as (keyof typeof extras)[]) {
		const v = extras[k];
		if (v !== undefined && Number.isFinite(v) && (v > 0 || (v === 0 && k === 'climb')))
			values[k] = String(Math.round(v));
	}
	const valid = shape && Number.isFinite(shape.km) && shape.km > 0 ? shape : undefined;
	const cut = valid ? Math.min(TRIM_KM, valid.km / 4) : 0;
	const available = valid
		? valid.route.filter(([x, y, d]) => Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(d))
		: [];
	const route =
		valid && privacy !== 'off'
			? trimRoute({ ...valid, route: available }, privacy === 'full' ? 0 : TRIM_KM)
			: [];
	const usable = route.some(([x, y]) => x !== route[0][0] || y !== route[0][1]);
	const safeShape = valid ? { ...valid, route: usable ? route : [] } : null;
	const parts = safeShape?.speed.length
		? splits(safeShape).filter((s) => s.pace > 0 && Number.isFinite(s.pace))
		: [];
	return {
		date: `${day} ${months[Number(month) - 1]} ${year}`,
		values,
		parts,
		shape: safeShape,
		hasGps: available.length >= 2,
		cutMeters: Math.floor(cut * 1000)
	};
}
export const hasRoute = (data: CardData) => Boolean(data.shape?.route.length);
export function visibleMetrics(keys: Metric[], data: CardData) {
	const available = keys.filter((k) => data.values[k] != null);
	return available.length ? available : metricKeys.filter((k) => data.values[k] != null).slice(0, 1);
}
export function privacyText(data: CardData, privacy: Privacy) {
	if (!data.hasGps) return '此紀錄沒有路線';
	if (privacy === 'off') return '已隱藏路線';
	if (!hasRoute(data)) return '路線資料不足';
	return privacy === 'full' ? '完整路線可能透露住處' : `起終點各隱藏 ${data.cutMeters} m`;
}
/** 復原只可加強保護。顯示完整路線需要每次當下的確認。 */
export function restore(previous: Settings, current: Settings, hasPhoto: boolean): Settings {
	let next = previous;
	if (current.privacy === 'off' || (previous.privacy === 'full' && current.privacy !== 'full'))
		next = { ...next, privacy: current.privacy };
	if (!hasPhoto && next.bg === 'own') next = { ...next, bg: 'auto' };
	return next;
}
export function safeBackPath(from: string | null, id: string | null) {
	const fallback = id ? '/run?id=' + encodeURIComponent(id) : '/runs';
	if (!from?.startsWith('/')) return fallback;
	try {
		const url = new URL(from, 'https://trace.invalid');
		if (url.origin === 'https://trace.invalid' && ['/', '/runs', '/run'].includes(url.pathname))
			return url.pathname + url.search + url.hash;
	} catch {
		/* 不把外部網址傳給導覽。 */
	}
	return fallback;
}

export const tabs = { style: '版型', data: '數據', layout: '排版', photo: '背景', route: '路線' };
export type Tab = keyof typeof tabs;
export type Change = (patch: Partial<Settings>, batch?: string) => void;
