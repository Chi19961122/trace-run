import { describe, expect, it } from 'vitest';
import type { RunShape } from '$lib/domain/types';
import { formatClock, trimRoute } from './horizon-card';

const shape = (over: Partial<RunShape> = {}): RunShape => ({ route: Array.from({ length: 101 }, (_, i) => [i / 100, 0, i / 10]), speed: [3], heart: null, km: 10, startMs: 0, endMs: 1, sunrise: null, sunset: null, daylight: false, ...over });
describe('路線與時間', () => {
	it('預設頭尾各切 300 公尺，短跑也不會切光', () => {
		const r = trimRoute(shape(), 0.3);
		expect([r[0][2], r.at(-1)![2]]).toEqual([0.3, 9.7]);
		expect(trimRoute(shape(), 0)).toHaveLength(101);
		expect(trimRoute(shape({ km: 0.8, route: Array.from({ length: 41 }, (_, i) => [i / 40, 0, i / 50]) }), 0.3).length).toBeGreaterThan(10);
	});
	it('經過取整的時間', () => {
		expect([formatClock(7512), formatClock(354.3), formatClock(59.6)]).toEqual(['2:05:12', '5:54', '1:00']);
	});
});
