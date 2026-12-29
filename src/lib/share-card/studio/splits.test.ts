import { describe, expect, it } from 'vitest';
import type { Split } from '$lib/domain/insight';
import { paceOffset, splitLayout } from './splits';

const parts = (n: number): Split[] =>
	Array.from({ length: n }, (_, i) => ({ km: i + 1, part: 1, pace: 360 + (i % 4) }));

describe('Split chart', () => {
	it('never awards a fractional kilometre, even when the tail is faster than all full kilometres', () => {
		const bars = splitLayout([...parts(6), { km: 7, part: 0.2, pace: 240 }], 906);
		expect(bars.filter((b) => b.best).map((b) => b.km)).toEqual([1]);
		expect(bars.at(-1)).toMatchObject({ partial: true, label: '+0.20', value: '4:00', best: false });
		expect(bars.map((b) => b.label)).toEqual(['1', '2', '3', '4', '5', '6', '+0.20']);
	});
	it('does not imply a full split on a short run or when the final metres round up', () => {
		expect(splitLayout([], 906)).toEqual([]);
		const bars = splitLayout([{ km: 1, part: 0.999, pace: 359.6 }], 906);
		expect(bars[0]).toMatchObject({ partial: true, best: false, value: '6:00' });
		expect(bars[0].label).toContain('0.999');
		expect(splitLayout([{ km: 1, part: 0.9996, pace: 320 }], 906)[0].label).toBe('<1');
	});
	it('keeps nearly even paces visually close and draws the quicker split higher', () => {
		const [a, b] = splitLayout(parts(2), 906);
		expect(a.level).toBeGreaterThan(b.level);
		expect(a.level - b.level).toBeLessThan(0.04);
	});
	it('centres constant indoor pace and uses the same faster-up scale as the bars', () => {
		expect(paceOffset([360, 360])(360)).toBe(0);
		const offset = paceOffset([360, 361]);
		expect(offset(360)).toBeGreaterThan(offset(361));
		expect(offset(360) - offset(361)).toBeLessThan(0.02);
	});
	it.each([10, 21, 42, 100, 199])(
		'preserves %i complete splits, actual kilometre numbers and a separate tail',
		(n) => {
			const source = parts(n);
			source[n - 1].pace = 312;
			source.push({ km: n + 1, part: 0.25, pace: 300 });
			const bars = splitLayout(source, 906);
			expect(bars).toHaveLength(n + 1);
			expect(bars[n - 1]).toMatchObject({ km: n, value: '5:12', best: true });
			expect(bars[0].label).toBe('1');
			expect(bars[n].label).toBe('+0.25');
			const labels = bars.filter((b) => b.label);
			for (let i = 1; i < labels.length; i++)
				expect(labels[i].center - labels[i - 1].center).toBeGreaterThan(65);
			for (const b of bars) {
				expect(b.center - b.bw / 2).toBeGreaterThanOrEqual(0);
				expect(b.center + b.bw / 2).toBeLessThanOrEqual(906);
			}
		}
	);
	it('pools only the neighbouring full kilometres on an ultra and retains the real winner and finish', () => {
		const source = parts(517);
		source[436].pace = 296;
		source.push({ km: 518, part: 0.7, pace: 280 });
		const bars = splitLayout(source, 906);
		expect(bars.length).toBeLessThanOrEqual(200);
		expect(bars.find((b) => b.best)).toMatchObject({ km: 437, value: '4:56' });
		expect(bars.at(-1)).toMatchObject({ label: '+0.70', value: '4:40' });
		expect(bars.at(-2)?.km).toBe(517);
	});
});
