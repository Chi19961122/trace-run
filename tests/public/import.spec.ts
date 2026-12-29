import { expect, test, type Page } from '@playwright/test';

const start = Date.parse('2026-11-21T01:00:00Z');
const file = (name: string, data: string | Buffer) => ({
	name, mimeType: 'application/octet-stream', buffer: typeof data === 'string' ? Buffer.from(data) : data
});
function gpx(vertical = false) {
	const points = Array.from({ length: 161 }, (_, i) => {
		const time = new Date(start + i * 4000).toISOString();
		const offset = i / 10000;
		return `<trkpt lat="${vertical ? offset : 0}" lon="${vertical ? 0 : offset}"><time>${time}</time>${vertical ? '' : '<extensions><hr>146</hr></extensions>'}</trkpt>`;
	});
	return file('personal-run.GPX', '<gpx><trk><trkseg>' + points.join('') + '</trkseg></trk></gpx>');
}

function fit() {
	const bytes = Buffer.alloc(12 + 12 + 9 * 101);
	bytes[0] = 12;
	bytes.writeUInt32LE(bytes.length - 12, 4);
	bytes.write('.FIT', 8);
	bytes.set([0x40, 0, 0, 20, 0, 2, 253, 4, 0x86, 5, 4, 0x86], 12);
	for (let i = 0; i <= 100; i++) {
		bytes.writeUInt32LE(start / 1000 - 631065600 + i, 25 + i * 9);
		bytes.writeUInt32LE(i * 300, 29 + i * 9);
	}
	return file('indoor.fit', bytes);
}

const input = (page: Page) => page.locator('input[type=file]');
const save = (page: Page) => page.getByRole('button', { name: '存到此瀏覽器' });
const welcome = (page: Page) => page.getByRole('button', { name: '匯入跑步檔案' });
const saved = (page: Page) => page.getByRole('link', { name: '分享這趟' });
const stored = (page: Page) => page.evaluate(async () => {
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open('trace-device');
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	try {
		const rows = await Promise.all(Array.from(db.objectStoreNames, name => new Promise<[string, unknown[]]>((resolve, reject) => {
			const request = db.transaction(name).objectStore(name).getAll();
			request.onsuccess = () => resolve([name, request.result]);
			request.onerror = () => reject(request.error);
		})));
		return Object.fromEntries(rows);
	} finally { db.close(); }
});

test('公開版免登入，匯入、做分享圖不傳檔不存跑步，重整丟棄預覽', async ({ page, context, baseURL }) => {
	const unexpected: string[] = [];
	context.on('request', r => {
		const url = new URL(r.url());
		// 產生的分享圖是本機 blob URL，其 origin 應與頁面相同。
		if (r.method() !== 'GET' || url.pathname.startsWith('/api/') || url.origin !== baseURL ||
			(url.search && url.search !== '?device') ||
			/personal-run|trkpt|\.gpx|\.fit/i.test(r.url())) unexpected.push(r.url());
	});
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	await expect(page.getByLabel('密碼')).toHaveCount(0);
	await input(page).setInputFiles(gpx());
	await expect(page.locator('a.last')).toHaveAccessibleName(/1.78 公里/);
	await expect(page.locator('.last .route svg')).toBeVisible();
	await expect.poll(() => page.locator('.last .route path').evaluate((el: SVGPathElement) => el.getBBox().width)).toBeGreaterThan(200);
	await page.getByRole('link', { name: '分享', exact: true }).click();
	await expect(page.getByAltText(/公里的分享圖/)).toBeVisible();
	await expect(page.getByRole('button', { name: '起終點各隱藏 300 m' })).toBeVisible();
	await page.getByRole('link', { name: '返回' }).click();
	await expect(save(page)).toBeVisible();
	expect(Object.values(await stored(page)).flat()).toHaveLength(0);
	expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
	await page.reload();
	await expect(welcome(page)).toBeEnabled();
	await expect(save(page)).toHaveCount(0);
	expect(unexpected).toEqual([]);
	expect((await page.request.get('/api/runs')).status()).toBe(404);
});

test('選完檔案就切換到範例，較晚讀完的檔案不會蓋掉手填草稿', async ({ page }) => {
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	const distance = page.getByLabel('距離（公里）');
	await distance.fill('8.25');
	await page.evaluate(() => {
		const read = File.prototype.arrayBuffer;
		File.prototype.arrayBuffer = async function () {
			const bytes = await read.call(this);
			await new Promise<void>(resolve => {
				window.addEventListener('finish-read', () => resolve(), { once: true });
				document.body.dataset.filePending = 'true';
			});
			return bytes;
		};
	});
	await input(page).setInputFiles(gpx());
	await expect(page.locator('body')).toHaveAttribute('data-file-pending', 'true');
	await page.getByRole('button', { name: '試用範例' }).click();
	await expect(page.getByAltText(/公里的分享圖/)).toBeVisible();
	await page.evaluate(() => window.dispatchEvent(new Event('finish-read')));
	await page.getByRole('link', { name: '返回', exact: true }).click();
	await expect(distance).toHaveValue('8.25');
	await expect(page.getByRole('button', { name: '關閉預覽' })).toHaveCount(0);
});

test('FIT 室內跑能離線取回，刪除與復原都包括曲線', async ({ page, context }) => {
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	await page.evaluate(async () => { await navigator.serviceWorker.ready; });
	expect((await page.evaluate(() => caches.keys())).some(k => k.startsWith('trace-device-shell-'))).toBe(true);
	await input(page).setInputFiles(fit());
	await expect(page.locator('a.last')).toHaveAccessibleName(/0.30 公里/);
	await save(page).click();
	await expect(saved(page)).toBeVisible();
	await context.setOffline(true);
	await page.reload();
	await page.locator('a.last').click();
	await expect(page.getByRole('slider', { name: '配速變化' })).toBeVisible();
	await page.getByRole('button', { name: '從此瀏覽器移除這一趟' }).click();
	await expect(welcome(page)).toBeEnabled();
	expect(Object.values(await stored(page)).flat()).toHaveLength(0);
	await page.getByRole('button', { name: '復原' }).click();
	await expect(saved(page)).toBeVisible();
	const rows = await stored(page);
	expect(rows.fileRuns).toHaveLength(1);
	expect(rows.shapes).toHaveLength(1);
});

test('只存相對路線，重匯同時同距離的新檔不套舊路線或心率，不能重複計入', async ({ page, browser, baseURL }) => {
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	await input(page).setInputFiles(gpx());
	await save(page).click();
	await expect(saved(page)).toBeVisible();
	await page.reload();
	await expect(page.getByRole('link', { name: '平均心率 146' })).toBeVisible();
	const rows = await stored(page);
	expect(JSON.stringify(rows)).not.toMatch(/"lat"|"lon"|personal-run|trkpt|\.GPX/);
	await input(page).setInputFiles(gpx(true));
	await expect(save(page)).toBeVisible();
	await expect(page.getByText('平均心率')).toHaveCount(0);
	await expect.poll(() => page.locator('.route path').evaluate((el: SVGPathElement) => el.getBBox().height)).toBeGreaterThan(100);
	await save(page).click();
	await expect(page.getByText(/已有相同時間/)).toBeVisible();
	expect(await stored(page)).toEqual(rows);
	await page.getByRole('button', { name: '關閉預覽' }).click();
	await expect(page.getByRole('link', { name: '平均心率 146' })).toBeVisible();
	const other = await browser.newPage({ baseURL });
	await other.goto('/');
	await expect(welcome(other)).toBeEnabled();
	await expect(saved(other)).toHaveCount(0);
	await other.close();
});

test('檔案錯誤可再試，IndexedDB 停用時仍可預覽', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(window, 'indexedDB', { value: undefined });
	});
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	await input(page).setInputFiles(file('bad.fit', 'bad'));
	await expect(page.getByText('請選擇有效的 FIT 活動檔')).toBeVisible();
	await input(page).setInputFiles(gpx());
	await save(page).click();
	await expect(page.getByText(/無法儲存/)).toBeVisible();
	await page.getByRole('link', { name: '分享', exact: true }).click();
	await expect(page.getByAltText(/公里的分享圖/)).toBeVisible();
});

test('分頁與安裝圖示可載入，切換小手機與桌機不超出畫面', async ({ page }) => {
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	for (const sel of ['link[rel="icon"][type="image/svg+xml"]', 'link[rel="apple-touch-icon"]', 'link[rel="manifest"]']) {
		const href = await page.locator(sel).evaluate((el: HTMLLinkElement) => el.href);
		const response = await page.request.get(href);
		expect(response.ok()).toBeTruthy();
		if (sel.includes('svg')) expect(await response.text()).toContain('aria-label="TRACE"');
		else if (sel.includes('apple')) expect((await response.body()).readUInt32BE(16)).toBe(180);
		else {
			const manifest = await response.json();
			expect(manifest.id).toBe('/');
			expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toContain('maskable');
			for (const { src, sizes } of manifest.icons) {
				const data = await (await page.request.get(src)).body();
				expect(data.readUInt32BE(16) + 'x' + data.readUInt32BE(20)).toBe(sizes);
			}
		}
	}
	expect(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name))).toEqual(['trace-device']);
	for (const size of [{ width: 320, height: 568 }, { width: 1280, height: 820 }]) {
		await page.setViewportSize(size);
		await expect(welcome(page)).toBeInViewport({ ratio: 1 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	}
});

test('公開版只提供手動、檔案和範例，沒有金鑰與平台下載入口', async ({ page }) => {
	await page.goto('/');
	await expect(welcome(page)).toBeEnabled();
	await expect(page.getByText(/Garmin|Strava|API|金鑰|Python/)).toHaveCount(0);
	await expect(page.locator('input[type=password],a[href*="connect/"]')).toHaveCount(0);
	await expect(page.getByRole('button', {name:'試用範例'})).toBeVisible();
	await input(page).setInputFiles(gpx());
	await expect(save(page)).toBeVisible();
	await expect(page.getByText(/Garmin|Strava|API|金鑰|Python/)).toHaveCount(0);
	await page.getByRole('button', {name:'關閉預覽'}).click();
	await expect(page.getByRole('button', {name:'製作圖卡'})).toBeVisible();
});
