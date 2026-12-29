import { describe, expect, it } from 'vitest';
import { addDays, mileageLevel, runTime, compare, dayName, lastSevenDays, monthCurve, previousMonth, splits, trend } from './insight';
import type { Run, RunShape } from './types';

const run = (id: string, date: string, km: number, pace: number): Run => ({ id, source: 'manual', date, distanceMeters: km * 1000, durationSeconds: km * pace });
const shape = (km: number, speed: number[]): RunShape => ({ route: [], speed, heart: null, km, startMs: 0, endMs: 0, sunrise: null, sunset: null, daylight: true });

describe('每公里', () => {
	it('配速照每一段的速度算，最後不滿一公里也列', () => {
		const s = splits(shape(2.5, [...Array(40).fill(2.5), ...Array(40).fill(4), ...Array(20).fill(5)]));
		expect(s.map((x) => [x.km, +x.part.toFixed(2), Math.round(x.pace)])).toEqual([[1, 1, 400], [2, 1, 250], [3, 0.5, 200]]);
	});
	it('最後一段太短不列；剛好整數公里不會多一段', () => {
		expect(splits(shape(3.05, Array(240).fill(3))).length).toBe(3);
		expect(splits(shape(5, Array(240).fill(3))).length).toBe(5);
	});
	it('前後半差很少就算穩', () => {
		const half = (a: number, b: number) => trend(shape(5, [...Array(120).fill(a), ...Array(120).fill(b)]));
		expect([half(3, 3.2), half(3, 2.8), half(3, 3.02)]).toEqual(['rise', 'fall', 'flat']);
	});
});

describe('跟自己比', () => {
	const old = [run('long', '2026-11-29', 21, 355), ...[350, 352, 354, 356, 358].map((p, i) => run(`p${i}`, `2026-12-0${i + 1}`, 8, p))];
	const say = (r: Run) => compare(r, [r, ...old]);
	it('最快、比平常快、差不多、慢一點', () => {
		expect(say(run('a', '2026-12-24', 8.2, 340))).toEqual({ kind: 'fast', seconds: 14, text: '6 趟 7～9 公里裡最快' });
		expect(say(run('a', '2026-12-24', 8, 354)).kind).toBe('same');
		expect(say(run('a', '2026-12-24', 8, 374))).toEqual({ kind: 'slower', seconds: 20, text: '每公里比平常慢 20 秒（6 趟 7～9 公里）' });
	});
	it('跑最遠優先；差不多距離的太少就不硬比', () => {
		expect(say(run('a', '2026-12-24', 25, 400)).kind).toBe('far');
		expect(say(run('a', '2026-12-24', 3, 300))).toMatchObject({ kind: 'none', text: '' });
	});
	it('昨天、今天、更早，跨年也對', () => {
		expect([dayName('2027-01-01', '2027-01-01'), dayName('2026-12-31', '2027-01-01'), dayName('2026-12-30', '2027-01-01')]).toEqual(['今天', '昨天', '12/30']);
		expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
	});
});

describe('首頁的圖', () => {
	const runs = [run('a', '2026-12-24', 8, 340), run('b', '2026-12-24', 2, 340), run('c', '2026-12-18', 5, 340), run('d', '2026-12-17', 9, 340)];
	it('最近 7 天含今天，同一天加在一起', () => {
		const w = lastSevenDays(runs, '2026-12-24');
		expect([w[0], w[6], w.length]).toEqual([{ date: '2026-12-18', meters: 5000 }, { date: '2026-12-24', meters: 10000 }, 7]);
	});
	it('每月累積只到指定的那天', () => {
		expect(monthCurve(runs, '2026-12', 18).slice(15)).toEqual([0, 9000, 14000]);
		expect([previousMonth('2027-01'), previousMonth('2026-12')]).toEqual(['2026-12', '2026-11']);
	});
});

it('週跑量和月曆在 7 與 12 公里切換色階', () => {
	expect([6999, 7000, 11999, 12000].map(mileageLevel)).toEqual([1, 2, 2, 3]);
});

it('跑步當地時間跨日，手動紀錄不帶時間', () => {
	const r = run('a', '2026-12-25', 6, 370);
	expect(runTime(r)).toBe('');
	expect(runTime({ ...r, startMs: Date.parse('2026-12-24T21:03Z'), offsetMinutes: 480 })).toBe('5:03');
});
