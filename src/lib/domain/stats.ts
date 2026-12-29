import type { LocalDate, Run, Shoe } from './types';

export function localDate(d = new Date()): LocalDate {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 週一為一週的開始。 */
export function weekStart(date: LocalDate): LocalDate {
	const d = new Date(`${date}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
	return d.toISOString().slice(0, 10);
}

export function distanceBetween(runs: Run[], from: LocalDate, to: LocalDate): number {
	return runs.reduce((sum, r) => (r.date >= from && r.date <= to ? sum + r.distanceMeters : sum), 0);
}

export function totals(runs: Run[], today: LocalDate) {
	return { week: distanceBetween(runs, weekStart(today), today), month: distanceBetween(runs, `${today.slice(0, 7)}-01`, today), year: distanceBetween(runs, `${today.slice(0, 4)}-01-01`, today) };
}

export function shoeDistance(shoe: Shoe, runs: Run[]): number {
	return runs.reduce((sum, r) => (r.shoeId === shoe.id ? sum + r.distanceMeters : sum), shoe.startDistanceMeters);
}

/** 某一年 1～12 月各跑多少。 */
export function monthlyDistance(runs: Run[], year: number): number[] {
	const months = new Array<number>(12).fill(0);
	for (const r of runs) if (r.date.startsWith(`${year}-`)) months[Number(r.date.slice(5, 7)) - 1] += r.distanceMeters;
	return months;
}

/** 月曆要的格子：週一開頭，前面補空格。 */
export function monthDays(year: number, month: number): Array<LocalDate | null> {
	const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(year, month, 0)).getUTCDate();
	return [...new Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)];
}
