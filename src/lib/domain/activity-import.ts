import { decodeFit, type ActivitySamples } from './activity-samples';
import { buildRunShape, type Sample } from './run-shape';
import type { Run, RunShape } from './types';

export const MAX_IMPORT_BYTES = 12 * 1024 * 1024;
const MAX_SAMPLES = 200_000;
const MAX_DISTANCE_METERS = 1_000_000;
const MAX_DURATION_SECONDS = 7 * 24 * 3600;

function fromFit(data: Uint8Array): ActivitySamples {
	if (data.length < 12 || (data[0] !== 12 && data[0] !== 14) ||
		data[8] !== 46 || data[9] !== 70 || data[10] !== 73 || data[11] !== 84) {
		throw new Error('請選擇有效的 FIT 活動檔');
	}
	const end = data[0] + new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(4, true);
	if (data.length !== end && data.length !== end + 2) throw new Error('FIT 紀錄檔格式不完整');
	const activity = decodeFit(data, MAX_SAMPLES);
	if ((activity.sessions ?? 0) > 1) throw new Error('請選擇只有一趟跑步的 FIT 活動檔');
	return activity;
}

function childText(point: Element, tag: string): string {
	return point.getElementsByTagNameNS('*', tag)[0]?.textContent?.trim() ?? '';
}

function coordinate(text: string | null, limit: number): number {
	if (!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text.trim()) || Math.abs(Number(text)) > limit) {
		throw new Error('GPX 缺少有效的座標');
	}
	return Number(text);
}

function fromGpx(data: Uint8Array): ActivitySamples {
	const xml = new TextDecoder().decode(data);
	// Reject external declarations and cap the XML tree size before constructing it.
	if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(xml)) throw new Error('請選擇一般的 GPX 活動檔');
	let count = 0;
	for (let i = xml.indexOf('<'); i >= 0; i = xml.indexOf('<', i + 1)) {
		if (++count > 600_000) throw new Error('GPX 紀錄點太多，請選較短的活動');
	}
	const doc = new DOMParser().parseFromString(xml, 'application/xml');
	if (doc.documentElement.localName !== 'gpx' || doc.getElementsByTagNameNS('*', 'parsererror').length) {
		throw new Error('請選擇有效的 GPX 活動檔');
	}
	const tracks = Array.from(doc.documentElement.children).filter((node) => node.localName === 'trk');
	if (tracks.length !== 1) throw new Error('請選擇只有一趟跑步的 GPX 活動檔');
	const samples: Sample[] = [];
	let km = 0;
	const rad = Math.PI / 180;
	for (const segment of Array.from(tracks[0].children)) {
		if (segment.localName !== 'trkseg') continue;
		let previous: Sample | undefined;
		for (const node of Array.from(segment.children)) {
			if (node.localName !== 'trkpt') continue;
			const lat = coordinate(node.getAttribute('lat'), 90), lon = coordinate(node.getAttribute('lon'), 180);
			const time = childText(node, 'time'), ms = Date.parse(time);
			if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/.test(time) ||
				!Number.isFinite(ms) || new Date(time.slice(0, 10)).getUTCDate() !== Number(time.slice(8, 10))) {
				throw new Error('GPX 的每個紀錄點都需要時間');
			}
			const before = samples.at(-1);
			if (!previous && before && (lat !== before.lat || lon !== before.lon)) {
				throw new Error('GPX 有分開的路線，請一次匯入一段');
			}
			if (previous) {
				const dy = (lat - previous.lat!) * rad, dx = (lon - previous.lon!) * rad;
				const a = Math.sin(dy / 2) ** 2 + Math.cos(lat * rad) * Math.cos(previous.lat! * rad) * Math.sin(dx / 2) ** 2;
				km += 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
			}
			const hr = Number(childText(node, 'hr')), ele = Number(childText(node, 'ele') || NaN);
			previous = { ms, lat, lon, km, hr: hr > 0 && hr < 255 ? hr : null, elevation: Math.abs(ele) < 20_000 ? ele : null };
			samples.push(previous);
		}
	}
	return { samples };
}

/** Convert one local activity to the same relative route and metrics used by the share card. */
export function importActivity(name: string, data: Uint8Array): { run: Run; shape: RunShape } {
	if (data.byteLength > MAX_IMPORT_BYTES) throw new Error('請選擇 12 MB 以內的活動檔');
	if (!data.length) throw new Error('活動檔是空的');
	let activity: ActivitySamples;
	if (/\.fit$/i.test(name)) activity = fromFit(data);
	else if (/\.gpx$/i.test(name)) activity = fromGpx(data);
	else throw new Error('請選擇 FIT 或 GPX 活動檔');

	const { samples } = activity;
	if (samples.length < 2) throw new Error('至少需要兩個有時間和距離的紀錄點');
	const last = samples.at(-1)!;
	const startMs = activity.startMs ?? samples[0].ms;
	const offsetMinutes = activity.offsetMinutes ?? -new Date(startMs).getTimezoneOffset();
	const distanceMeters = activity.distanceMeters ?? Math.round(last.km * 1000);
	const durationSeconds = activity.durationSeconds ?? Math.round((last.ms - startMs) / 1000);
	if (last.km < 0.2 || distanceMeters < 200) throw new Error('這趟跑步至少需要 200 公尺');
	if (distanceMeters > MAX_DISTANCE_METERS || last.km * 1000 > MAX_DISTANCE_METERS ||
		durationSeconds < 1 || durationSeconds > MAX_DURATION_SECONDS ||
		last.ms <= samples[0].ms || startMs > samples[0].ms || last.ms - startMs > MAX_DURATION_SECONDS * 1000) {
		throw new Error('請確認活動的時間和距離');
	}

	let sum = 0, count = 0, max = 0;
	for (let i = 0; i < samples.length; i++) {
		const s = samples[i];
		if (i && (s.ms < samples[i - 1].ms || s.km < samples[i - 1].km)) throw new Error('活動的時間或距離順序有誤');
		if (s.hr) { sum += s.hr; count++; max = Math.max(max, s.hr); }
	}
	const run: Run = {
		id: 'file-' + crypto.randomUUID(), source: 'file',
		date: new Date(startMs + offsetMinutes * 60_000).toISOString().slice(0, 10),
		startMs, offsetMinutes, distanceMeters, durationSeconds,
		avgHr: activity.avgHr ?? (count ? Math.round(sum / count) : undefined),
		maxHr: activity.maxHr ?? (count ? max : undefined)
	};
	const shape = buildRunShape(samples, 240, 2);
	if (!shape.speed.some(Boolean)) shape.speed = [];
	return { run, shape };
}
