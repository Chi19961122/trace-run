import { describe, expect, it } from 'vitest';
import { importActivity, MAX_IMPORT_BYTES } from './activity-import';

const start = Date.parse('2025-04-01T23:59:00Z');
const bytes = (text: string) => new TextEncoder().encode(text);
const point = (seconds: number, lon: number, extra = '') =>
	`<trkpt lat='0' lon='${lon}'><time>${new Date(start + seconds * 1000).toISOString()}</time>${extra}</trkpt>`;
const gpx = (points: string) =>
	`<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:t="urn:test"><trk><trkseg>${points}</trkseg></trk></gpx>`;

// Synthetic FIT with optional coordinates and session summary.
function fit(summary = true, route = false) {
	const data = new Uint8Array(2048);
	const view = new DataView(data.buffer);
	const time = start / 1000 - 631_065_600;
	let p = 14;
	function put(...nums: number[]) { data.set(nums, p); p += nums.length; }
	function uint(n: number) { view.setUint32(p, n, true); p += 4; }
	put(0x40, 0, 0, 20, 0, route ? 5 : 3, 253, 4, 0x86, 5, 4, 0x86, 3, 1, 2);
	if (route) put(0, 4, 0x85, 1, 4, 0x85);
	for (let i = 0; i <= 60; i++) {
		put(0); uint(time + i); uint(i * 400); put(i % 3 ? 150 : 255);
		if (route) { uint(0); uint(i * 430); }
	}
	if (summary) {
		put(0x41, 0, 0, 18, 0, 5, 2, 4, 0x86, 8, 4, 0x86, 9, 4, 0x86, 16, 1, 2, 17, 1, 2);
		put(1); uint(time - 1); uint(57_000); uint(24_123); put(145, 161);
		put(0x42, 0, 0, 34, 0, 2, 253, 4, 0x86, 5, 4, 0x86);
		put(2); uint(time + 60); uint(time + 60 + 8 * 3600);
	}
	data[0] = 14;
	data.set(bytes('.FIT'), 8);
	view.setUint32(4, p - 14, true);
	return data.slice(0, p);
}

describe('importActivity', () => {
	it('GPX uses local time and measured path length, with no file name or absolute coordinates in the result', () => {
		const source = bytes(gpx(Array.from({ length: 61 }, (_, i) =>
			point(i, 0.12345678 + i * 0.00004, `<ele>${i}</ele><extensions><t:hr>${130 + i}</t:hr></extensions>`)).join('')));
		const result = importActivity('private-name.GPX', source);
		const { run, shape } = result;
		const local = new Date(start);
		expect(run).toMatchObject({
			source: 'file', date: `${local.getFullYear()}-04-0${local.getDate()}`, startMs: start,
			offsetMinutes: -local.getTimezoneOffset(), distanceMeters: 267, durationSeconds: 60,
			avgHr: 160, maxHr: 190
		});
		expect(run.id).toMatch(/^file-[\da-f-]{36}$/);
		expect(importActivity('private-name.gpx', source).run.id).not.toBe(run.id);
		expect(shape.route.length).toBeGreaterThan(2);
		expect(shape.route.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true);
		expect(shape.heart?.[0]).toBe(130);
		expect(shape.elevation?.at(-1)).toBe(60);
		expect(shape.speed[0]).toBeCloseTo(4.448);
		expect(JSON.stringify(result)).not.toMatch(/private-name|0\.12345678|"lat"|"lon"/);
	});

	it('sparse GPX keeps real route points without inventing speed or heart rate', () => {
		const { run, shape } = importActivity('test.gpx', bytes(gpx(point(0, 0) + point(90, 0.003))));
		expect(run.distanceMeters).toBe(334);
		expect(run.avgHr).toBeUndefined();
		expect(shape.heart).toBeNull();
		expect(shape.speed).toEqual([]);
		expect(shape.route).toHaveLength(2);
	});

	it('GPX does not draw a line across gaps between segments', () => {
		const track = point(0, 0) + point(60, 0.002) + '</trkseg><trkseg>' + point(90, 0.004) + point(150, 0.006);
		expect(() => importActivity('test.gpx', bytes(gpx(track)))).toThrow(/分開的路線/);
	});

	it('FIT gives priority to timer, distance, start time and heart rate summary, using the recorded offset', () => {
		const { run, shape } = importActivity('test.FIT', fit());
		expect(run).toMatchObject({
			source: 'file', startMs: start - 1000, date: '2025-04-02', offsetMinutes: 480,
			distanceMeters: 241, durationSeconds: 57, avgHr: 145, maxHr: 161
		});
		expect(shape.route).toEqual([]);
		expect(shape.speed[0]).toBe(4);
	});

	it('FIT can use timed records without a session, skipping missing heart rate values', () => {
		const raw = fit(false), padded = new Uint8Array(raw.length + 4);
		padded.set(raw, 4);
		const { run } = importActivity('test.fit', padded.subarray(4));
		expect(run).toMatchObject({ startMs: start, distanceMeters: 240, durationSeconds: 60, avgHr: 150, maxHr: 150 });
	});

	it('FIT exposes only a normalized route for GPS records', () => {
		const { shape } = importActivity('test.fit', fit(true, true));
		expect(shape.route).toHaveLength(60);
		expect(shape.route[0]).toEqual([0, 0, 0]);
		expect(shape.route.at(-1)?.[0]).toBe(1);
		expect(JSON.stringify(shape)).not.toMatch(/"lat"|"lon"/);
	});

	it('rejects invalid, truncated or inconsistent FIT records', () => {
		const raw = fit();
		expect(() => importActivity('test.fit', raw.slice(0, -1))).toThrow(/FIT/);
		raw[21] = 0; // first field has zero width
		expect(() => importActivity('test.fit', raw)).toThrow(/FIT/);
		expect(() => importActivity('test.fit', bytes(gpx('')))).toThrow(/FIT/);
	});

	it.each([
		'<html></html>', gpx('<trkpt>'), gpx('<trkpt lat="0" lon="1"/>'),
		gpx((point(0, 0) + point(90, 0.003)).replaceAll('2025-04-01', '2025-02-31')),
		gpx(point(0, 0) + point(1, 190)), gpx(point(0, 0) + point(1, 0.0001)),
		gpx(point(0, 0) + point(20, 0.002) + point(10, 0.003)),
		'<!DOCTYPE gpx [<!ENTITY x SYSTEM "https://example.invalid/test">]>' + gpx(point(0, 0) + point(90, 0.003))
	])('rejects unsafe, malformed or incomplete GPX %#', (xml) => {
		expect(() => importActivity('test.gpx', bytes(xml))).toThrow(/[\u4e00-\u9fff]/);
	});

	it('rejects unsupported names, empty files and oversized files', () => {
		expect(() => importActivity('test.gpx.zip', fit())).toThrow(/FIT 或 GPX/);
		expect(() => importActivity('test.fit', new Uint8Array(0))).toThrow(/空/);
		expect(() => importActivity('test.gpx', new Uint8Array(MAX_IMPORT_BYTES + 1))).toThrow(/12 MB/);
	});
});
