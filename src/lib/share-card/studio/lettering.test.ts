import { describe, expect, it, vi } from 'vitest';
import { fitColumns, lettering } from './lettering';

describe('Metric typography', () => {
	it('keeps captions readable when a long duration shares a row with a short ascent', () => {
		const { widths, scale } = fitColumns([600, 48], [100, 188], 500);
		expect(widths).toEqual([312, 188]);
		expect(scale).toBeCloseTo(0.52);
	});
	it('does not stretch short values to fill space', () => {
		expect(fitColumns([170, 130], [92, 150], 360)).toEqual({ scale: 1, widths: [190, 170] });
	});
	it('centres the visible digits and scales both axes together', () => {
		const c = {
			save() {},
			restore() {},
			measureText: () => ({
				actualBoundingBoxLeft: -4,
				actualBoundingBoxRight: 160,
				actualBoundingBoxAscent: 91,
				actualBoundingBoxDescent: 3
			}),
			translate: vi.fn(),
			transform: vi.fn(),
			fillText: vi.fn()
		};
		const run = lettering(c as unknown as CanvasRenderingContext2D, '1:23:45', '120px sans-serif', 0);
		expect(run.width).toBe(156);
		run.draw(365, 820, 0.7);
		expect(c.translate).toHaveBeenCalledWith(365, 820);
		const matrix = c.transform.mock.calls[0];
		expect(matrix[0]).toEqual(0.7);
		expect(matrix[3]).toEqual(0.7);
		expect(c.fillText).toHaveBeenCalledWith('1:23:45', -82, 0);
	});
});
