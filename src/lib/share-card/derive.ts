import { distanceBetween, weekStart } from '$lib/domain/stats';
import type { LocalDate, Run } from '$lib/domain/types';

/** 戰果卡的推導資料：本週累積與 № 流水號，都由跑步紀錄算出，不另外存。 */
export interface ShareCardWeekBadge {
	week: number;
	totalWeeks: number | null;
}

export interface ShareCardWeeklyAccumulation {
	/** 那一週（週一起）到當天為止的跑步距離。 */
	actualMeters: number;
	/** 沒有課表，恆為 null；renderer 遇到 null 就不畫目標。 */
	targetMeters: number | null;
}

export function deriveWeeklyAccumulation(runs: Run[], date: LocalDate): ShareCardWeeklyAccumulation {
	return { actualMeters: distanceBetween(runs, weekStart(date), date), targetMeters: null };
}

const sortKey = (run: Run) => `${run.date}|${String(run.startMs ?? 0).padStart(15, '0')}|${run.id}`;

/** 這是第幾趟跑步（從 1 起算）。 */
export function deriveWorkoutSerial(runs: Run[], run: Run): number {
	const key = sortKey(run);
	return runs.filter((r) => r.id !== run.id && sortKey(r) < key).length + 1;
}
