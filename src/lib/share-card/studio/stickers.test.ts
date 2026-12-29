import { describe, expect, it } from 'vitest';
import type { Run, RunShape } from '$lib/domain/types';
import { cardData, defaults } from './model';
import { groups, makeSticker, options } from './stickers';

const run: Run = {
	id: 'test',
	date: '2026-12-20',
	source: 'file',
	distanceMeters: 2000,
	durationSeconds: 660,
	ascentMeters: 0
};
const shape: RunShape = {
	km: 2,
	route: [[0, 0, 0], [1, 0, 0.5], [1, 1, 1], [0, 1, 1.5], [0, 0, 2]],
	speed: [2, 3, 3, 2],
	heart: null,
	startMs: 0,
	endMs: 660000,
	sunrise: null,
	sunset: null,
	daylight: true
};

describe('Sticker availability', () => {
	const outdoor = cardData(run, shape, 'cut');
	const manual = cardData({ ...run, source: 'manual' }, undefined, 'cut');
	it('keeps three groups and the four quick choices for complete GPS data', () => {
		expect(Object.keys(groups)).toEqual(['usual', 'single', 'custom']);
		expect(options('usual', outdoor, '', [], false).map((s) => s.id)).toEqual([
			'combo', 'stats', 'route', 'splits'
		]);
	});
	it('retains a stats-only combination and never creates missing sensors, maps or splits', () => {
		expect(options('usual', manual, '', [], false).map((s) => s.id)).toEqual(['stats']);
		expect(options('single', manual, '   ', [], false).map((s) => s.id)).toEqual([
			'distance', 'pace', 'time', 'climb', 'mark', 'date'
		]);
		expect(manual.values.climb).toBe('0');
	});
	it('keeps real split data when the route is hidden or has no usable points', () => {
		for (const data of [
			cardData(run, shape, 'off'),
			cardData(run, { ...shape, route: [] }, 'cut'),
			cardData(run, { ...shape, route: [shape.route[0], shape.route[2], shape.route[4]] }, 'cut')
		]) {
			expect(options('usual', data, '', [], false).map((s) => s.id)).toEqual(['stats', 'splits']);
			expect(options('single', data, '', [], false).some((s) => s.geo)).toBe(false);
			expect(options('custom', data, '', ['time', 'power', 'pace'], true)).toMatchObject([
				{ geo: false, keys: ['time', 'pace'] }
			]);
		}
	});
	it('allows an isolated route but never replaces a cleared selection with defaults', () => {
		expect(options('custom', outdoor, '', [], true)).toMatchObject([{ geo: true, keys: [] }]);
		expect(options('custom', outdoor, '', [], false)).toEqual([]);
		expect(options('custom', manual, '', ['hr'], true)).toEqual([]);
	});
	it('rejects stale specifications before allocating an empty or unsafe PNG', async () => {
		const drawing = { ...defaults(), data: manual, photo: null, images: { track: null, sunset: null } };
		const stale = options('single', outdoor, 'test', [], false).filter((s) =>
			['route', 'splits', 'note'].includes(s.id)
		);
		expect(stale).toHaveLength(3);
		for (const spec of stale) {
			await expect(makeSticker(spec, drawing, 'white')).rejects.toThrow('沒有這項資料');
		}
	});
});
