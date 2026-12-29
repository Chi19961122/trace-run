import type { Images } from './art';
import { ratioHeight, type Settings } from './model';

export const bgSrc = { track: '/trace/track.jpg', sunset: '/trace/sunset.jpg' } as const;
async function picture(src: string) {
	const image = new Image();
	image.src = src;
	try {
		await image.decode();
		return image;
	} catch {
		return null;
	}
}

export async function loadArt(): Promise<Images> {
	const fonts = ['gro', 'normal', 'mono', 'tall', 'race'].map((n) =>
		document.fonts?.load('32px tr' + n, '0').catch(() => [])
	);
	const [track, sunset] = await Promise.all([
		picture(bgSrc.track),
		picture(bgSrc.sunset),
		Promise.all(fonts)
	]);
	return { track, sunset };
}

/** 限制保留的照片大小，瀏覽器負責 EXIF 方向。離開畫面時由呼叫者釋放。 */
export async function decodePhoto(file: File) {
	if (typeof createImageBitmap !== 'function') throw new Error('這個瀏覽器無法載入照片，請改用內建背景');
	if (file.size > 40 * 1024 * 1024) throw new Error('照片過大，請使用 40 MB 以下的照片');
	const url = URL.createObjectURL(file);
	try {
		const image = await picture(url);
		if (!image) throw new Error('照片無法開啟，請換一張 JPG 或 PNG');
		const fraction = Math.min(1, 2880 / Math.max(image.width, image.height));
		if (fraction === 1) return await createImageBitmap(image);
		const cv = canvas(Math.round(image.width * fraction), Math.round(image.height * fraction));
		try {
			cv.getContext('2d')!.drawImage(image, 0, 0, cv.width, cv.height);
			return await createImageBitmap(cv);
		} finally {
			release(cv);
		}
	} finally {
		URL.revokeObjectURL(url);
	}
}
export function canvas(width: number, height: number) {
	const cv = document.createElement('canvas');
	cv.width = Math.max(1, Math.round(width));
	cv.height = Math.max(1, Math.round(height));
	return cv;
}
export function release(cv: HTMLCanvasElement) {
	cv.width = 1;
	cv.height = 1;
}
export function png(cv: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) =>
		cv.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('圖片無法產生'))), 'image/png')
	);
}
export function outputSize(s: Settings) {
	return { width: 1080, height: ratioHeight[s.ratio] };
}

export function download(blob: Blob, name: string) {
	const a = document.createElement('a');
	const url = URL.createObjectURL(blob);
	a.download = name;
	a.href = url;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/** Safari 要求在點擊當下送出檔案。所有繪圖、編碼都在按鈕啟用前完成。 */
export async function shareImage(blob: Blob, name: string) {
	const file = new File([blob], name, { type: 'image/png' });
	try {
		if (navigator.share && navigator.canShare?.({ files: [file] })) {
			await navigator.share({ files: [file] });
			return;
		}
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') return;
	}
	download(blob, name);
}
export async function copyImage(blob: Blob) {
	if (!window.isSecureContext || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
		throw new Error('無法複製');
	await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export class RecentImage {
	// 取代舊圖片時先讓它失效。畫圖較慢、快速換版或離頁都不會把過期資料交給使用者。
	private id = 0;
	private url = '';
	private timer?: ReturnType<typeof setTimeout>;
	private frame?: number;
	private stopFrames() {
		clearTimeout(this.timer);
		if (this.frame !== undefined) cancelAnimationFrame(this.frame);
		this.frame = undefined;
	}
	discard() {
		this.stopFrames();
		this.id++;
		if (this.url) URL.revokeObjectURL(this.url);
		this.url = '';
	}
	async replace(make: () => Promise<Blob>) {
		this.discard();
		const id = this.id;
		// Chromium may defer toBlob for seconds when a static page stops requesting frames.
		// 只在編碼較慢時要求更新畫面，不重新繪圖。完成、換圖或離頁就停止。
		const nextFrame = () => {
			this.frame = requestAnimationFrame(nextFrame);
		};
		this.timer = setTimeout(nextFrame, 100);
		try {
			const blob = await make();
			if (this.id !== id) return null;
			this.url = URL.createObjectURL(blob);
			return { url: this.url, blob };
		} catch (error) {
			if (this.id === id) throw error;
			return null;
		} finally {
			if (this.id === id) this.stopFrames();
		}
	}
}
