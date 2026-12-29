import { describe, it, expect, vi } from 'vitest';
import type { Run, RunShape } from '$lib/domain/types';
import { cardData, type Settings } from './model';
import { ink } from './route';

const run: Run = {
	id: 'map',
	date: '2026-12-20',
	source: 'file',
	distanceMeters: 2000,
	durationSeconds: 640
};
const shape: RunShape = {
	km: 2,
	startMs: 0,
	endMs: 640000,
	sunrise: null,
	sunset: null,
	daylight: true,
	heart: null,
	speed: [],
	route: [
		[0, 0, 0],
		[1, 0, 0.3],
		[1, 0.25, 1],
		[1, 1, 1.7],
		[0, 1, 2]
	]
};

function context() {
	const stops = vi.fn(),
		strokes: [unknown, number][] = [],
		fills: unknown[] = [];
	const strokeOps: string[] = [],
		fillOps: string[] = [];
	const c = {
		save() {},
		restore() {},
		beginPath() {},
		arc() {},
		globalCompositeOperation: 'source-over',
		lineWidth: 0,
		fillStyle: '',
		strokeStyle: '',
		moveTo: vi.fn(),
		lineTo: vi.fn(),
		createLinearGradient: vi.fn(() => ({ addColorStop: stops })),
		stroke() {
			strokes.push([this.strokeStyle, this.lineWidth]);
			strokeOps.push(this.globalCompositeOperation);
		},
		fill() {
			fills.push(this.fillStyle);
			fillOps.push(this.globalCompositeOperation);
		}
	};
	return { c, canvas: c as unknown as CanvasRenderingContext2D, strokes, fills, stops, strokeOps, fillOps };
}

describe('Route drawing', () => {
	const data = cardData(run, shape, 'cut');
	const modes: Settings['routeStyle'][] = ['solid', 'outline', 'gradient'];
	it.each(modes)('%s only renders the safe points and skips hidden GPS', (routeStyle) => {
		const { c, canvas, stops } = context();
		const opts = { data, routeStyle, weight: 1 as const };
		ink(canvas, 400, 400, 800, 600, '#fa3322', { ...opts, data: cardData(run, shape, 'off') });
		expect(c.moveTo).not.toHaveBeenCalled();
		ink(canvas, 400, 400, 800, 600, '#fa3322', opts);
		expect(c.moveTo).toHaveBeenCalledTimes(1);
		expect(c.lineTo).toHaveBeenCalledTimes(2);
		const [[x, y]] = c.moveTo.mock.calls,
			[[a, b], [u, v]] = c.lineTo.mock.calls;
		expect([x, a, u]).toEqual([400, 400, 400]);
		expect((b - y) / (v - y)).toBeCloseTo(0.25);
		expect(stops).toHaveBeenCalledTimes(routeStyle === 'gradient' ? 2 : 0);
	});
	it.each(modes)('%s keeps the sticker monochrome regardless of the card', (routeStyle) => {
		const { canvas, strokes, fills, stops } = context();
		ink(canvas, 400, 400, 800, 600, '#eb384d', { data, routeStyle, weight: 1 }, 21, '#eeeefe', null, true);
		expect(strokes).toEqual([['#eb384d', expect.any(Number)]]);
		expect(fills).toEqual(['#eb384d', '#eb384d']);
		expect(stops).not.toHaveBeenCalled();
	});
	it('cuts out the styled sticker outline and the starting ring without filling the paper', () => {
		const { canvas, strokes, fills, strokeOps, fillOps } = context();
		const col = '#197569';
		ink(
			canvas,
			400,
			400,
			800,
			600,
			col,
			{ data, routeStyle: 'outline', weight: 1 },
			21,
			'#000000',
			'#131624',
			'styled'
		);
		expect(strokeOps).toEqual(['source-over', 'destination-out']);
		expect(strokes[1][1]).toBeLessThan(strokes[0][1]);
		expect(strokes.map(([color]) => color)).toEqual([col, col]);
		expect(fillOps).toEqual(['source-over', 'destination-out', 'source-over']);
		expect(fills).toEqual([col, col, col]);
	});
	it('uses one shared gradient on the sticker and both endpoints, without a border', () => {
		const { canvas, strokes, fills, stops, strokeOps } = context();
		const col = '#f64b24';
		ink(
			canvas,
			400,
			400,
			800,
			600,
			col,
			{ data, routeStyle: 'gradient', weight: 1 },
			21,
			'#000000',
			null,
			'styled'
		);
		expect(stops).toHaveBeenCalledTimes(2);
		expect(stops).toHaveBeenCalledWith(0, col);
		expect(stops.mock.calls[1][1]).not.toBe(col);
		expect(strokeOps).toEqual(['source-over']);
		expect(fills[0]).toBe(strokes[0][0]);
		expect(fills[2]).toBe(strokes[0][0]);
	});
	it('leaves the paper default alone and protects low-contrast dark outlines', () => {
		const paper = context(),
			dark = context();
		ink(
			paper.canvas,
			400,
			400,
			800,
			600,
			'#f64b24',
			{ data, routeStyle: 'solid', weight: 1 },
			19,
			'#17191b',
			'#f6f5f0'
		);
		expect(paper.strokes).toEqual([['#f64b24', 19 * (600 / 630)]]);
		ink(
			dark.canvas,
			400,
			400,
			800,
			600,
			'#197569',
			{ data, routeStyle: 'outline', weight: 1 },
			19,
			'#ffffff',
			'#131624'
		);
		expect(dark.strokes.map(([color]) => color)).toEqual(['#ffffff', '#197569', '#ffffff']);
	});
	it('preserves the exact chosen color and adds an edge against a matching background', () => {
		const widths = ([0, 1, 2] as const).map((weight) => {
			const { canvas, strokes } = context();
			ink(
				canvas,
				400,
				400,
				800,
				600,
				'#ffffff',
				{ data, routeStyle: 'solid', weight },
				19,
				'#111111',
				'#ffffff'
			);
			expect(strokes[0][0]).not.toBe('#ffffff');
			expect(strokes[0][1]).toBeGreaterThan(strokes[1][1]);
			expect(strokes[1][0]).toBe('#ffffff');
			return strokes[1][1];
		});
		expect(widths[0]).toBeLessThan(widths[1]);
		expect(widths[1]).toBeLessThan(widths[2]);
	});
});
