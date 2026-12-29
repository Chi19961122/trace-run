// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cardData } from '../share-card/studio/model';
import { demoRun } from './demo-run';
import { SHAPE_VERSION } from './run-shape';

describe('demoRun', () => {
	it('feeds the editor with five measured splits totaling 26:40 for 5 km', () => {
		const { run, shape } = demoRun();
		expect(run).toMatchObject({ id: 'demo', source: 'file', distanceMeters: 5000, durationSeconds: 1600 });
		expect(shape).toMatchObject({ km: 5, v: SHAPE_VERSION, startMs: run.startMs });
		expect(shape.endMs - shape.startMs).toBe(1_600_000);
		const data = cardData(run, shape, 'cut');
		expect(data.values).toEqual({ distance: '5.00', time: '26:40', pace: '5′20″', hr: '152', cadence: '172', power: '224' });
		expect(data.parts.map((s) => Math.round(s.pace))).toEqual([336, 322, 325, 312, 305]);
		expect(data.parts.reduce((sum, s) => sum + s.pace * s.part, 0)).toBeCloseTo(1600, 8);
	});

	it('preserves the loop and distinct endpoints after the default privacy cut', () => {
		const { run, shape } = demoRun();
		const cut = cardData(run, shape, 'cut');
		expect(cut.cutMeters).toBe(300);
		const route = cut.shape!.route;
		expect(route[0][2]).toBe(0.3);
		expect(route.at(-1)![2]).toBe(4.7);
		expect(shape.route.every(([x, y, km], i) =>
			x >= 0 && x <= 1 && y >= 0 && y <= 1 && km === i / 100)).toBe(true);
		for (const points of [shape.route, route]) {
			const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
			expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.95);
			expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.45);
			expect(Math.hypot(xs[0] - xs.at(-1)!, ys[0] - ys.at(-1)!)).toBeGreaterThan(0.05);
		}
		expect(cardData(run, shape, 'off').shape?.route).toEqual([]);
		expect(cardData(run, shape, 'full').shape?.route).toEqual(shape.route);
		expect(JSON.stringify({ run, shape })).not.toMatch(/"lat"|"lon"|"latitude"|"longitude"/);
	});

	it('keeps time-weighted heart rate, cadence and power consistent with the charts', () => {
		const { run, shape } = demoRun();
		expect(shape.speed).toHaveLength(240);
		const seconds = shape.speed.map((speed) => run.distanceMeters / shape.speed.length / speed);
		for (const [values, average] of [[shape.heart!, run.avgHr], [shape.cadence!, run.cadence], [shape.power!, run.power]] as const) {
			expect(values).toHaveLength(seconds.length);
			expect(new Set(values).size).toBeGreaterThan(5);
			const sum = values.reduce((total, value, i) => total + value * seconds[i], 0);
			expect(Math.round(sum / run.durationSeconds)).toBe(average);
		}
		expect(Math.max(...shape.heart!)).toBe(run.maxHr);
	});

	it('returns an independent, reproducible preview each time', () => {
		const first = demoRun(), next = demoRun();
		expect(next).toEqual(first);
		first.run.distanceMeters = 0;
		first.shape.route[0][0] = -1;
		first.shape.heart![0] = 0;
		expect(demoRun()).toEqual(next);
	});
});
