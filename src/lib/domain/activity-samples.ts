import type { Sample } from './run-shape';

const FIT_EPOCH = 631_065_600;
interface Definition {
	le: boolean;
	message: number;
	size: number;
	fields: Record<number, { offset: number; width: number }>;
}

export interface ActivitySamples {
	samples: Sample[];
	sessions?: number;
	startMs?: number;
	offsetMinutes?: number;
	distanceMeters?: number;
	durationSeconds?: number;
	avgHr?: number;
	maxHr?: number;
}

const invalid = () => new Error('FIT 紀錄檔格式不完整');

/** Read FIT record, session and activity messages. */
export function decodeFit(data: Uint8Array, maxSamples = Infinity): ActivitySamples {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const defs: Definition[] = [], activity: ActivitySamples = { samples: [] };
	if (data.length < 12 || data[0] < 12) throw invalid();
	const end = data[0] + view.getUint32(4, true);
	if (end > data.length) throw invalid();
	let p = data[0], timestamp = 0;
	while (p < end) {
		const header = data[p++], compressed = Boolean(header & 0x80);
		if (!compressed && header & 0x40) {
			if (p + 5 > end || data[p + 1] > 1) throw invalid();
			const le = data[p + 1] === 0, message = view.getUint16(p + 2, le);
			const count = data[p + 4], fields: Definition['fields'] = {};
			p += 5;
			let size = 0;
			if (p + 3 * count > end) throw invalid();
			for (let i = 0; i < count; i++, p += 3) {
				const width = data[p + 1];
				if (!width) throw invalid();
				fields[data[p]] = { offset: size, width };
				size += width;
			}
			if (header & 0x20) {
				if (p >= end) throw invalid();
				const extra = data[p++];
				if (p + 3 * extra > end) throw invalid();
				for (let i = 0; i < extra; i++, p += 3) size += data[p + 1];
			}
			if (!size) throw invalid();
			defs[header & 15] = { le, message, size, fields };
			continue;
		}
		const def = defs[compressed ? (header >> 5) & 3 : header & 15];
		if (!def || p + def.size > end) throw invalid();
		// Never let a field read spill into the next field or message.
		const value = (id: number, width: 1 | 2 | 4, signed = false): number | undefined => {
			const field = def.fields[id];
			if (!field || field.width !== width) return;
			const pos = p + field.offset;
			if (signed) {
				const n = view.getInt32(pos, def.le);
				return n === 0x7fffffff ? undefined : n;
			}
			const n = width === 1 ? data[pos] : width === 2 ? view.getUint16(pos, def.le) : view.getUint32(pos, def.le);
			return n === 2 ** (8 * width) - 1 ? undefined : n;
		};
		if (compressed) {
			const offset = header & 31;
			if (!timestamp) throw invalid();
			timestamp += (offset - (timestamp & 31) + 32) % 32;
		} else if (def.fields[253]) {
			timestamp = value(253, 4) ?? 0;
		}

		if (def.message === 20) {
			const distance = value(5, 4);
			if (distance !== undefined && timestamp) {
				if (activity.samples.length >= maxSamples) throw new Error('FIT 紀錄點太多，請選較短的活動');
				const lat = value(0, 4, true), lon = value(1, 4, true);
				const fix = lat !== undefined && lon !== undefined && Math.abs(lat) <= 2 ** 30;
				const cadence = value(4, 1), elevation = value(78, 4) ?? value(2, 2);
				activity.samples.push({
					ms: (timestamp + FIT_EPOCH) * 1000, km: distance / 1e5,
					lat: fix ? (lat * 180) / 2 ** 31 : null, lon: fix ? (lon * 180) / 2 ** 31 : null,
					hr: value(3, 1) ?? null, power: value(7, 2) ?? null,
					// 錶記的是單腳每分鐘幾步，乘 2 才是平常說的步頻
					cadence: cadence === undefined ? null : (cadence + (value(53, 1) ?? 0) / 128) * 2,
					elevation: elevation === undefined ? null : elevation / 5 - 500
				});
			}
		} else if (def.message === 18) {
			activity.sessions = (activity.sessions ?? 0) + 1;
			const start = value(2, 4), distance = value(9, 4), timer = value(8, 4) || value(7, 4);
			if (start) activity.startMs = (start + FIT_EPOCH) * 1000;
			if (distance) activity.distanceMeters = Math.round(distance / 100);
			if (timer) activity.durationSeconds = Math.round(timer / 1000);
			activity.avgHr = value(16, 1) || undefined;
			activity.maxHr = value(17, 1) || undefined;
		} else if (def.message === 34) {
			const local = value(5, 4);
			if (local && timestamp && Math.abs(local - timestamp) <= 14 * 3600) {
				activity.offsetMinutes = Math.round((local - timestamp) / 60);
			}
		}
		p += def.size;
	}
	return activity;
}
