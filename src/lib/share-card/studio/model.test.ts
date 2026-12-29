import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Run, RunShape } from '$lib/domain/types';
import {
	cardData,
	cardDetails,
	contrast,
	isLightColor,
	readableInk,
	paperColor,
	defaults,
	restore,
	visibleMetrics,
	privacyText,
	hasRoute,
	safeBackPath
} from './model';
import { options } from './stickers';
import { RecentImage, outputSize } from './io';

const run: Run = {
	id: 'test-run',
	source: 'file',
	date: '2026-12-20',
	distanceMeters: 2000,
	durationSeconds: 660,
	avgHr: 150,
	ascentMeters: 0
};
function sample(km = 2): RunShape {
	return {
		km,
		route: Array.from({ length: 21 }, (_, i) => [i / 20, i / 40, (i * km) / 20]),
		speed: [2, 2, 4, 4],
		heart: null,
		startMs: 0,
		endMs: 660000,
		sunrise: null,
		sunset: null,
		daylight: true
	};
}
afterEach(() => {
	vi.unstubAllGlobals();
});

describe('共用的分享資料', () => {
	it('手動輸入的配速四捨五入到整秒，滿 60 秒要進位', () => {
		const manual: Run = { id: 'manual', date: run.date, source: 'manual', distanceMeters: 5000, durationSeconds: 1600 };
		expect(cardData(manual, undefined, 'cut').values.pace).toBe('5′20″');
		expect(cardData({ ...manual, durationSeconds: 1799 }, undefined, 'cut').values.pace).toBe('6′00″');
	});
	it('只傳入裁過的路線，起終點各保護 300 公尺，保留分段數據及原紀錄', () => {
		const source = sample();
		const result = cardData(run, source, 'cut');
		expect(result.values).toEqual({ distance: '2.00', time: '11:00', pace: '5′30″', climb: '0', hr: '150' });
		expect(result.shape?.route).toEqual(source.route.slice(3, 18));
		expect(result.parts.map((p) => p.pace)).toEqual([500, 250]);
		expect(privacyText(result, 'cut')).toBe('起終點各隱藏 300 m');
		expect(source.route).toHaveLength(21);
		expect(cardData(run, source, 'full').shape?.route).toEqual(source.route);
	});
	it('800 公尺短跑裁掉頭尾各四分之一，路線只剩一點時不補線', () => {
		const short = sample(0.8);
		const data = cardData(run, short, 'cut');
		expect(data.cutMeters).toBe(200);
		expect(data.shape?.route).toEqual(short.route.slice(5, 16));
		const sparse = { ...short, route: [short.route[0], short.route[10], short.route[20]] };
		expect(hasRoute(cardData(run, sparse, 'cut'))).toBe(false);
		expect(hasRoute(cardData(run, sparse, 'full'))).toBe(true);
	});
	it('隱藏路線後數據和分段還在，含路線的貼圖都不能複製', () => {
		const data = cardData(run, sample(), 'off');
		expect(data.shape?.route).toEqual([]);
		expect(data.parts).toHaveLength(2);
		for (const group of ['usual', 'single', 'custom'] as const) {
			const items = options(group, data, '', ['distance'], true);
			expect(items.some((t) => t.geo)).toBe(false);
		}
		expect(options('usual', data, '', [], false).map((t) => t.id)).toEqual(['stats', 'splits']);
	});
	it('室內跑保留分段，手動紀錄不虛構感測器、GPS 和分段', () => {
		const indoor = cardData(run, { ...sample(), route: [] }, 'cut');
		expect(indoor.hasGps).toBe(false);
		expect(indoor.parts).toHaveLength(2);
		const manual = cardData(
			{ ...run, source: 'manual', avgHr: undefined, ascentMeters: undefined },
			undefined,
			'cut'
		);
		expect(manual.parts).toEqual([]);
		expect(manual.shape).toBeNull();
		expect(visibleMetrics(['hr', 'power', 'climb', 'time'], manual)).toEqual(['time']);
		expect(options('single', manual, '', [], false).map((t) => t.id)).toEqual([
			'distance',
			'pace',
			'time',
			'mark',
			'date'
		]);
		expect(options('custom', manual, '', [], false)).toEqual([]);
	});
	it('常用組合不受主卡編輯順序影響，自選依照點選順序', () => {
		const data = cardData(run, sample(), 'cut');
		expect(
			options('usual', data, '', [], false)
				.slice(0, 2)
				.map((x) => x.keys)
		).toEqual([
			['distance', 'pace', 'time'],
			['distance', 'pace', 'time']
		]);
		expect(options('custom', data, '', ['time', 'hr'], true)[0]).toMatchObject({
			keys: ['time', 'hr'],
			geo: true
		});
		expect(options('single', data, 'go!', [], false).at(-1)?.id).toBe('note');
	});
});

describe('分享編輯狀態', () => {
	it('復原和重做都無法打開完整路線，也不會帶回已移除的照片', () => {
		const saved = { ...defaults(), privacy: 'full', bg: 'own' } as const;
		for (const privacy of ['cut', 'off'] as const) {
			expect(restore(saved, { ...defaults(), privacy }, false)).toMatchObject({ privacy, bg: 'auto' });
		}
		expect(restore(defaults(), { ...defaults(), privacy: 'off' }, true).privacy).toBe('off');
	});
	it('手動紀錄預設海報，檔案及範例預設路線，每次重新開啟都有獨立設定', () => {
		const first = defaults('manual');
		first.style = 2;
		first.ratio = '4x5';
		first.bg = 'own';
		first.caption = 'test';
		first.privacy = 'full';
		first.details.push('shoe');
		first.metrics.pop();
		expect(defaults('file')).toEqual({ ...defaults('manual'), style: 0 });
		expect(defaults('manual')).toMatchObject({
			style: 1,
			bg: 'auto',
			ratio: '9x16',
			metrics: ['distance', 'pace', 'time'],
			details: [],
			privacy: 'cut',
			caption: ''
		});
	});
	it('四款共用三種輸出比例', () => {
		for (const style of [0, 1, 2, 3]) {
			const o = { ...defaults(), style };
			for (const [ratio, height] of [
				['9x16', 1920],
				['4x5', 1350],
				['1x1', 1080]
			] as const)
				expect(outputSize({ ...o, ratio })).toEqual({ width: 1080, height });
		}
	});
	it('附加資料取用這一趟與當週總量，不帶入空欄位', () => {
		const details = cardDetails(run, [run, { ...run, id: 'old', date: '2026-12-02' }], '  Zoom  ');
		expect(details.shoe).toBe('Zoom');
		expect(details.weeklyKm).toBe('WEEK 2.0 KM');
		expect(details.weather).toBeUndefined();
		expect(cardDetails(run, [], '  ').shoe).toBeUndefined();
	});
	it('保留跑步類型、體感和天氣，零度也會顯示', () => {
		const outdoor: Run = { ...run, workoutType: 'tempo', perceivedEffort: 'normal', weather: 'cloudy', temperatureC: 0 };
		expect(cardDetails(outdoor, [])).toMatchObject({
			workoutType: 'TEMPO RUN', effort: 'STEADY', weather: 'CLOUDY 0°C'
		});
		expect(cardDetails({ ...run, temperatureC: -3 }, []).weather).toBe('-3°C');
		expect(cardDetails({ ...run, temperatureC: NaN }, []).weather).toBeUndefined();
	});
	it('返回連結只走站內頁面', () => {
		for (const from of [
			'https://other.invalid',
			'//other.invalid',
			'/\\other.invalid',
			'/\t/other.invalid',
			'/share',
			'/api/runs'
		])
			expect(safeBackPath(from, 'a&b')).toBe('/run?id=a%26b');
		expect(safeBackPath('/runs?month=2026-10', null)).toBe('/runs?month=2026-10');
		expect(safeBackPath(null, null)).toBe('/runs');
	});
	it('新圖完成後舊的結果和錯誤都作廢，離開時回收網址', async () => {
		const revoke = vi.fn(),
			create = vi.fn(() => 'blob:only-the-latest');
		vi.stubGlobal('URL', { revokeObjectURL: revoke, createObjectURL: create });
		const recent = new RecentImage();
		let finish!: (blob: Blob) => void, fail!: (error: Error) => void;
		const first = recent.replace(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				})
		);
		const second = recent.replace(
			() =>
				new Promise((_, reject) => {
					fail = reject;
				})
		);
		const latest = new Blob(['new']);
		expect(await recent.replace(async () => latest)).toEqual({ url: 'blob:only-the-latest', blob: latest });
		finish(new Blob(['old']));
		fail(new Error('old'));
		expect(await Promise.all([first, second])).toEqual([null, null]);
		expect(create).toHaveBeenCalledTimes(1);
		recent.discard();
		expect(revoke).toHaveBeenCalledWith('blob:only-the-latest');
		await expect(
			recent.replace(async () => {
				throw new Error('current');
			})
		).rejects.toThrow('current');
	});
	it('只在慢速編碼時要求更新，換圖、完成、失敗與離頁都停止', async () => {
		vi.useFakeTimers();
		const frame = vi
			.fn()
			.mockReturnValueOnce(0)
			.mockReturnValueOnce(1)
			.mockReturnValueOnce(2)
			.mockReturnValueOnce(3);
		const cancel = vi.fn();
		vi.stubGlobal('requestAnimationFrame', frame);
		vi.stubGlobal('cancelAnimationFrame', cancel);
		vi.stubGlobal('URL', { createObjectURL: () => 'blob:current', revokeObjectURL: vi.fn() });
		const recent = new RecentImage();
		try {
			await recent.replace(async () => new Blob());
			vi.advanceTimersByTime(101);
			expect(frame).not.toHaveBeenCalled();
			const pending = () => {
				let finish!: (blob: Blob) => void, fail!: (error: Error) => void;
				const result = recent.replace(
					() =>
						new Promise<Blob>((resolve, reject) => {
							finish = resolve;
							fail = reject;
						})
				);
				vi.advanceTimersByTime(101);
				return { finish, fail, result };
			};
			const old = pending();
			const active = pending();
			expect(cancel).toHaveBeenCalledWith(0);
			old.finish(new Blob());
			expect(await old.result).toBeNull();
			expect(cancel).not.toHaveBeenCalledWith(1);
			active.finish(new Blob());
			await active.result;
			expect(cancel).toHaveBeenCalledWith(1);
			const failed = pending();
			failed.fail(new Error('failed'));
			await expect(failed.result).rejects.toThrow('failed');
			expect(cancel).toHaveBeenCalledWith(2);
			const leaving = pending();
			recent.discard();
			expect(cancel).toHaveBeenCalledWith(3);
			leaving.finish(new Blob());
			expect(await leaving.result).toBeNull();
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('Solid colors', () => {
	it.each(['#000000', '#ffffff', '#757575', '#767676', '#777777', '#f54b25', '#012345'])(
		'%s always has readable text without tinting the chosen paper',
		(solid) => {
			for (const ink of ['black', 'white', 'auto'] as const) {
				const o = { ...defaults(), bg: 'solid' as const, solid, ink };
				const choice = readableInk(o);
				const light = choice === 'auto' ? !isLightColor(solid) : choice === 'white';
				expect(paperColor(o)).toBe(solid);
				expect(contrast(solid, light ? '#ffffff' : '#000000')).toBeGreaterThanOrEqual(4.5);
			}
		}
	);
});
