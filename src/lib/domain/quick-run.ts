import { localDate } from './stats';
import type { Run } from './types';

export type Fields = { km: string; hours: string; minutes: string; seconds: string; date: string };
export const blankRun = (): Fields => ({ km: '', hours: '', minutes: '', seconds: '', date: '' });

type Result = { field: keyof Fields; error: string } | { meters: number; seconds: number; date: string };

export function readRun(values: Fields, today = localDate()): Result {
	const km = values.km.trim().replace(',', '.');
	const meters = Math.round(Number(km) * 1000);
	if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(km) || meters < 10 || meters > 1_000_000) {
		return { field: 'km', error: km ? '距離請填 0.01 到 1,000 公里，最多兩位小數' : '請填距離' };
	}
	for (const field of ['hours', 'minutes', 'seconds'] as const) {
		if (!/^\d*$/.test(values[field])) return { field, error: '時間請填整數' };
	}
	if (+values.seconds > 59) return { field: 'seconds', error: '秒數請填 0 到 59' };
	const seconds = +values.hours * 3600 + +values.minutes * 60 + +values.seconds;
	if (!seconds) return { field: 'minutes', error: '請填時間' };
	if (seconds > 7 * 86400) return { field: +values.hours > 168 ? 'hours' : 'minutes', error: '時間最長 7 天' };
	const date = values.date || today;
	const d = new Date(date + 'T12:00:00');
	if (!Number.isFinite(d.getTime()) || localDate(d) !== date || date > today) return { field: 'date', error: '請確認日期' };
	return { meters, seconds, date };
}

export function matches(run: Run | undefined, result: Result): run is Run {
	return !!run && 'meters' in result && run.source === 'manual' && result.date === run.date &&
		run.distanceMeters === result.meters && run.durationSeconds === result.seconds;
}
