import { SHAPE_VERSION } from './run-shape';
import type { Run, RunShape } from './types';

// Fictional street blocks, a footbridge and two winding park paths. Drawing units only.
type Corner = [x: number, y: number, rounding?: number];
const path: Corner[] = [
	[223, 326], [281, 456], [234, 511, 48], [181, 516, 48], [122, 464, 48],
	[108, 390], [47, 408], [0, 290], [88, 255], [69, 208],
	[247, 137], [271, 194], [325, 172], [372, 288], [441, 262],
	[462, 313], [539, 279], [615, 242, 48], [654, 208, 48], [695, 215, 48],
	[753, 314], [865, 266], [840, 210], [906, 184], [899, 158],
	[982, 124], [1000, 82], [966, 0], [851, 45], [794, 67, 48],
	[720, 60, 48], [665, 38, 48], [605, 40, 48], [547, 79, 48], [524, 123, 48],
	[523, 181, 48], [545, 221, 48], [584, 310, 48], [590, 371, 48], [548, 409, 48],
	[480, 423, 48], [425, 399, 48], [378, 409, 48], [337, 439], [281, 309]
];

function parkLoop(): RunShape['route'] {
	// Round tight street corners and broader park bends with quadratic arcs.
	const points: Corner[] = [path[0]];
	for (let i = 1; i < path.length - 1; i++) {
		const [x, y, radius = 8] = path[i];
		const approach = ([u, v]: Corner) => {
			const t = Math.min(0.45, radius / Math.hypot(u - x, v - y));
			return [(u - x) * t, (v - y) * t];
		};
		const [ax, ay] = approach(path[i - 1]), [bx, by] = approach(path[i + 1]);
		for (let j = 0; j <= 5; j++) {
			const a = (1 - j / 5) ** 2, b = (j / 5) ** 2;
			points.push([x + ax * a + bx * b, y + ay * a + by * b]);
		}
	}
	points.push(path[path.length - 1]);

	// Equal arc-length samples put the privacy cuts exactly 300 m from each end.
	let total = 0;
	const distances = points.map(([x, y], i) => {
		if (i) total += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
		return total;
	});
	let right = 1;
	const samples = Array.from({ length: 501 }, (_, i) => {
		const d = total * (i / 500);
		while (distances[right] < d) right++;
		const t = (d - distances[right - 1]) / (distances[right] - distances[right - 1]);
		const [x, y] = points[right - 1], [u, v] = points[right];
		return [x + (u - x) * t, y + (v - y) * t];
	});
	const xs = samples.map(([x]) => x), ys = samples.map(([, y]) => y);
	const left = Math.min(...xs), top = Math.min(...ys), width = Math.max(...xs) - left;
	return samples.map(([x, y], i) => [(x - left) / width, (y - top) / width, i / 100]);
}

/** Synthetic preview only. Return new values on every visit so editor changes never carry over. */
export function demoRun(): { run: Run; shape: RunShape } {
	const date = '2026-05-17', startMs = Date.parse(date + 'T06:20:00+08:00');
	const splits = [336, 322, 325, 312, 305];
	const durationSeconds = splits.reduce((sum, seconds) => sum + seconds, 0);
	// 48 equal-distance bins per km. Keep the small pace fluctuations centered on each split.
	const pace = splits.flatMap((seconds, km) => {
		const variation = Array.from({ length: 48 }, (_, j) => {
			const i = 48 * km + j;
			return 8 * Math.sin(i / 9) + 5 * Math.cos(i / 3.7) + 2 * Math.sin(i * 1.7);
		});
		const mean = variation.reduce((a, b) => a + b, 0) / variation.length;
		return variation.map((v) => seconds + v - mean);
	});
	const heart = pace.map((_, i) => Math.round(118 + 30 * (1 - Math.exp(-i / 27)) + i / 15 + 2 * Math.sin(i / 11)));
	const cadence = pace.map((p, i) => Math.round(172 + (320 - p) * 0.24 + 2 * Math.cos(i / 5)));
	const power = pace.map((p, i) => Math.round(224 + (320 - p) * 0.9 + 6 * Math.sin(i / 7)));
	const average = (values: number[]) =>
		Math.round(values.reduce((sum, v, i) => sum + v * pace[i], 0) / (durationSeconds * 48));
	const run: Run = {
		id: 'demo', source: 'file', date, startMs, offsetMinutes: 480,
		distanceMeters: 5000, durationSeconds, avgHr: average(heart), maxHr: Math.max(...heart),
		cadence: average(cadence), power: average(power)
	};
	const shape: RunShape = {
		v: SHAPE_VERSION, route: parkLoop(), km: 5, startMs, endMs: startMs + durationSeconds * 1000,
		speed: pace.map((p) => 1000 / p), heart, cadence, power, elevation: null,
		daylight: true, sunrise: null, sunset: null
	};
	return { run, shape };
}
