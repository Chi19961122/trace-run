import { expect, it } from 'vitest';
import { monthDays, monthlyDistance, shoeDistance, totals, weekStart } from './stats';
import type { Run, Shoe } from './types';

const run = (date: string, distanceMeters: number, shoeId?: string): Run => ({ id: date + distanceMeters, source: 'manual', date, distanceMeters, durationSeconds: 60, shoeId });
it('一週從週一開始，跨年也對', () => {
	expect(weekStart('2026-12-27')).toBe('2026-12-21');
	expect(weekStart('2027-01-01')).toBe('2026-12-28');
});
it('本週、本月、今年分開加總', () => {
	expect(totals([run('2026-12-25', 5_000), run('2026-12-20', 4_000), run('2026-11-29', 21_000), run('2025-12-25', 9_000)], '2026-12-25')).toEqual({ week: 5_000, month: 9_000, year: 30_000 });
});
it('跑鞋里程含加入前已跑的距離，只算穿這雙的', () => {
	const shoe: Shoe = { id: 's', name: 'A', isDefault: true, startDistanceMeters: 100_000, reminderDistanceMeters: 700_000, startedAt: '2026-12-01', archived: false };
	expect(shoeDistance(shoe, [run('2026-12-25', 5_000, 's'), run('2026-12-24', 8_000)])).toBe(105_000);
});
it('每月里程只算那一年', () => {
	const m = monthlyDistance([run('2026-12-25', 5_000), run('2026-12-01', 1_000), run('2026-01-31', 3_000), run('2025-12-25', 9_000)], 2026);
	expect([m.length, m[0], m[10], m[11]]).toEqual([12, 3_000, 0, 6_000]);
});
it('月曆從週一開始，2028 年二月有 29 天', () => {
	const dec = monthDays(2026, 12), feb = monthDays(2028, 2);
	expect([dec.indexOf('2026-12-01'), dec.at(-1)]).toEqual([1, '2026-12-31']);
	expect([feb.filter(Boolean).length, feb.at(-1)]).toEqual([29, '2028-02-29']);
	expect(monthDays(2027, 8).indexOf('2027-08-01')).toBe(6);
});
