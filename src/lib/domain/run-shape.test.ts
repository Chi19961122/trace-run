import { describe, expect, it } from 'vitest';
import { buildRunShape, sunTimes, type Sample } from './run-shape';

/** 從某個時間開始、每秒一點、等速往東跑。 */
function samples(startMs: number, seconds: number, speed = 3, extra: (i: number) => Partial<Sample> = () => ({})): Sample[] {
	return Array.from({ length: seconds }, (_, i) => ({ ms: startMs + i * 1000, km: (i * speed) / 1000, lat: 25, lon: 121.5 + (i * speed) / 100_890, hr: 150, ...extra(i) }));
}
const taipei = (text: string) => Date.parse(`${text}+08:00`);

describe('sunTimes', () => {
	it.each([['2026-11-29T05:00', '06:20', '17:04'], ['2026-06-21T19:00', '05:04', '18:47']])('台北 %s 的日出日落與天文資料差 3 分鐘內', (at, rise, set) => {
		const s = sunTimes(taipei(at), 25.04, 121.56)!, day = at.slice(0, 11);
		expect(Math.abs(s.rise - taipei(day + rise))).toBeLessThan(180_000);
		expect(Math.abs(s.set - taipei(day + set))).toBeLessThan(180_000);
	});
	it('極夜沒有日出', () => expect(sunTimes(Date.UTC(2026, 11, 21, 12), 75, 20)).toBeNull());
});

describe('buildRunShape', () => {
	it('途中日出會對到當時跑到的公里數', () => {
		const s = buildRunShape(samples(taipei('2026-11-29T06:00'), 3600));
		expect(s.sunrise!.km).toBeGreaterThan(3);
		expect(s.sunrise!.km).toBeLessThan(4.2);
		expect(s.sunset).toBeNull();
	});
	it('晚上是夜跑，中午是白天', () => {
		expect(buildRunShape(samples(taipei('2026-11-29T19:00'), 1800)).daylight).toBe(false);
		expect(buildRunShape(samples(taipei('2026-11-29T12:00'), 1800)).daylight).toBe(true);
	});
	it('路線只剩相對座標', () => {
		const s = buildRunShape(samples(taipei('2026-11-29T19:00'), 1800));
		expect(Math.max(...s.route.flatMap(([x, y]) => [x, y]))).toBeLessThanOrEqual(1);
		expect(Math.min(...s.route.flatMap(([x, y]) => [x, y]))).toBeGreaterThanOrEqual(0);
		expect(JSON.stringify(s)).not.toMatch(/121\.|lat|lon/);
	});
	it('停下來等紅燈不會拉低配速', () => {
		const list = samples(taipei('2026-11-29T19:00'), 1800).map((p) => (p.ms > taipei('2026-11-29T19:10') ? { ...p, ms: p.ms + 120_000 } : p));
		expect(Math.min(...buildRunShape(list).speed)).toBeGreaterThan(2.9);
	});
	it('室內跑沒有路線，沒心率也畫得出來', () => {
		const s = buildRunShape(samples(taipei('2026-11-29T19:00'), 1800, 3, () => ({ lat: null, lon: null, hr: null })));
		expect(s.route).toEqual([]);
		expect(s.heart).toBeNull();
	});
	it('太短的紀錄說清楚原因', () => expect(() => buildRunShape(samples(0, 10))).toThrow('太短'));
});
