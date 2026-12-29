import { expect, test } from 'vitest';
import { blankRun, matches, readRun } from './quick-run';

const today = '2026-09-25';
const form = { ...blankRun(), km: '5', minutes: '26', seconds: '40' };

test('quick entry accepts partial clocks, decimal keyboards and longer runs', () => {
	expect(readRun(form, today)).toEqual({ date: today, meters: 5000, seconds: 1600 });
	expect(readRun({ ...form, km: '21,10', hours: '1', seconds: '', date: '2026-08-25' }, today))
		.toEqual({ date: '2026-08-25', meters: 21100, seconds: 5160 });
	expect(readRun({ ...blankRun(), km: '.50', seconds: '58' }, today)).toMatchObject({ meters: 500, seconds: 58 });
	expect(readRun({ ...blankRun(), km: '10', minutes: '63' }, today)).toMatchObject({ meters: 10000, seconds: 3780 });
});
test('invalid input cannot create a card', () => {
	for (const km of ['', '.', '0', '-2', 'Infinity', '1e2', '5.001', '1001']) {
		expect(readRun({ ...form, km }, today)).toHaveProperty('field', 'km');
	}
	for (const patch of [{ seconds: '60' }, { hours: '169' }, { minutes: '1.5' }, { hours: '-4' },
		{ minutes: '', seconds: '' }, { date: '2026-09-26' }, { date: '2026-02-30' }]) {
		expect(readRun({ ...form, ...patch }, today)).toHaveProperty('error');
	}
});
test('only the exact saved manual entry matches', () => {
	const run = { id: 'saved', date: today, source: 'manual' as const, distanceMeters: 5000, durationSeconds: 1600 };
	expect(matches(run, readRun(form, today))).toBe(true);
	expect(matches({ ...run, source: 'file' }, readRun(form, today))).toBe(false);
	expect(matches(run, readRun({ ...form, minutes: '25' }, today))).toBe(false);
	expect(matches(run, readRun(form, '2026-09-26'))).toBe(false);
});
