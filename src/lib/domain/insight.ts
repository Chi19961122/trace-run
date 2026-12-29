import type { LocalDate, Run, RunShape } from './types';

export interface Split { km: number; /** 這一段有多長；最後一段可能不滿 1 公里。 */ part: number; pace: number }

/** 沿距離等分的速度 → 每公里配速（秒）。太短的不列。 */
export function splits(shape: RunShape): Split[] {
	const n = shape.speed.length, step = shape.km / n, out: Split[] = [];
	for (let k = 0; k < Math.ceil(shape.km - 0.0005); k++) {
		const end = Math.min(k + 1, shape.km);
		let time = 0, dist = 0;
		for (let i = Math.floor(k / step); i < n && i * step < end; i++) {
			const d = Math.min(end, (i + 1) * step) - Math.max(k, i * step);
			if (d > 0 && shape.speed[i] > 0) { dist += d; time += (d * 1000) / shape.speed[i]; }
		}
		if (dist > 0 && end - k >= 0.2) out.push({ km: k + 1, part: end - k, pace: time / dist });
	}
	return out;
}

/** 前半和後半比，差 2% 以上才算有變化。 */
export function trend(shape: RunShape): 'rise' | 'fall' | 'flat' {
	const mid = Math.floor(shape.speed.length / 2), avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
	const change = avg(shape.speed.slice(mid)) / avg(shape.speed.slice(0, mid)) - 1;
	return change > 0.02 ? 'rise' : change < -0.02 ? 'fall' : 'flat';
}

const DAY = 86_400_000;
export const addDays = (d: LocalDate, by: number): LocalDate => new Date(Date.parse(`${d}T12:00:00Z`) + by * DAY).toISOString().slice(0, 10);
const kmOf = (r: Run) => r.distanceMeters / 1000;
const paceOf = (r: Run) => r.durationSeconds / kmOf(r);

export function dayName(date: LocalDate, today: LocalDate): string {
	return date === today ? '今天' : date === addDays(today, -1) ? '昨天' : shortDate(date);
}
export const shortDate = (date: LocalDate): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

export interface Verdict { kind: 'far' | 'fast' | 'faster' | 'slower' | 'same' | 'none'; /** 跟平常每公里差幾秒。 */ seconds: number; /** 點開才看到的說明。 */ text: string }

/** 這一趟跟自己差不多距離的跑步比起來怎樣。 */
export function compare(run: Run, runs: Run[]): Verdict {
	const km = kmOf(run), around = Math.round(km), band = Math.max(1, Math.round(km * 0.12)), lo = Math.max(0, around - band), hi = around + band;
	if (runs.length >= 5 && runs.every((r) => r.id === run.id || r.distanceMeters < run.distanceMeters)) return { kind: 'far', seconds: 0, text: `${runs.length} 趟裡跑最遠` };
	const others = runs.filter((r) => r.id !== run.id && kmOf(r) >= lo && kmOf(r) <= hi).map(paceOf).sort((a, b) => a - b);
	if (others.length < 4) return { kind: 'none', seconds: 0, text: '' };
	const peers = `${others.length + 1} 趟 ${lo}～${hi} 公里`, diff = Math.round(paceOf(run) - others[Math.floor(others.length / 2)]), seconds = Math.abs(diff);
	if (paceOf(run) < others[0]) return { kind: 'fast', seconds, text: `${peers}裡最快` };
	if (seconds <= 5) return { kind: 'same', seconds, text: `跟平常 ${lo}～${hi} 公里差不多` };
	return { kind: diff < 0 ? 'faster' : 'slower', seconds, text: `每公里比平常${diff < 0 ? '快' : '慢'} ${seconds} 秒（${peers}）` };
}

/** 到今天為止的 7 天，舊的在前。 */
export function lastSevenDays(runs: Run[], today: LocalDate): Array<{ date: LocalDate; meters: number }> {
	return Array.from({ length: 7 }, (_, i) => { const date = addDays(today, i - 6); return { date, meters: runs.reduce((a, r) => (r.date === date ? a + r.distanceMeters : a), 0) }; });
}

/** 那個月從 1 日累積到第 days 日，每天一個值。 */
export function monthCurve(runs: Run[], month: string, days: number): number[] {
	const v = new Array<number>(days).fill(0);
	for (const r of runs) if (r.date.startsWith(`${month}-`)) { const d = Number(r.date.slice(8)) - 1; if (d < days) v[d] += r.distanceMeters; }
	let sum = 0;
	return v.map((x) => (sum += x));
}

export function previousMonth(month: string): string {
	const [y, m] = month.split('-').map(Number);
	return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** 日曆和近七天都以當天的總公尺數分級。 */
export function mileageLevel(meters: number): 1 | 2 | 3 {
	return meters < 7_000 ? 1 : meters < 12_000 ? 2 : 3;
}

export function runTime(run: Run): string {
	if (run.startMs === undefined) return '';
	const time = new Date(run.startMs + (run.offsetMinutes ?? 0) * 60_000);
	return `${time.getUTCHours()}:${String(time.getUTCMinutes()).padStart(2, '0')}`;
}
