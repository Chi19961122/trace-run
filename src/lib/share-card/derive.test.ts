import { describe, expect, it } from 'vitest';
import type { Run } from '$lib/domain/types';
import { deriveWeeklyAccumulation, deriveWorkoutSerial } from './derive';

const run = (id: string, date: string, distanceMeters = 5_000, startMs?: number): Run => ({ id, source: 'manual', date, distanceMeters, durationSeconds: 1_800, startMs });

describe('戰果卡推導資料', () => {
	it('本週累積從週一算到當天，不含上週和之後', () => {
		const runs = [run('a', '2026-08-09', 99_000), run('b', '2026-08-10', 8_000), run('c', '2026-08-14', 16_000), run('d', '2026-08-15', 7_000)];
		expect(deriveWeeklyAccumulation(runs, '2026-08-14')).toEqual({ actualMeters: 24_000, targetMeters: null });
	});
	it('流水號依日期、時間排序，同一天兩趟不會同號', () => {
		const runs = [run('b', '2026-08-14', 5_000, 2_000), run('a', '2026-08-14', 5_000, 1_000), run('c', '2026-08-01')];
		expect(runs.map((r) => deriveWorkoutSerial(runs, r))).toEqual([3, 2, 1]);
	});
});
