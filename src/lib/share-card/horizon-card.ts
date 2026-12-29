import type { RunShape } from '$lib/domain/types';

/** 預設切掉頭尾，避免從路線看出住處。 */
export const TRIM_KM = 0.3;

export function formatClock(seconds: number): string {
	const s = Math.round(seconds), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
	return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

export function trimRoute(shape: RunShape, trimKm: number): RunShape['route'] {
	const cut = Math.min(trimKm, shape.km / 4), kept = shape.route.filter(([, , km]) => km >= cut && km <= shape.km - cut);
	return kept.length > 1 ? kept : [];
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function blur(v: number[], r: number): number[] {
	return v.map((_, i) => { let n = 0, d = 0; for (let k = -r * 3; k <= r * 3; k++) { const w = Math.exp(-(k * k) / (2 * r * r)); n += v[clamp(i + k, 0, v.length - 1)] * w; d += w; } return n / d; });
}

export function spread(v: number[], least: number): number[] {
	const s = [...v].sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.03)], hi = s[Math.floor(s.length * 0.985)];
	// 整趟都很平均時不硬拉高，保留平緩的樣子
	const range = Math.max(hi - lo, least), base = (1 - (hi - lo) / range) / 2;
	return v.map((x) => { const n = base + (x - lo) / range; return n < 0 ? -0.3 * Math.tanh(-n * 2) : Math.min(n, 1.08); });
}
