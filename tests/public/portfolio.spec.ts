import { expect, test, type Page } from '@playwright/test';

function form(page: Page) {
	const field = (name: string) => page.getByLabel(name, { exact: true });
	return {
		distance: field('距離（公里）'),
		hours: field('時'),
		minutes: field('分'),
		seconds: field('秒'),
		pace: page.locator('output').filter({ hasText: /5:20/ }),
		save: page.getByRole('checkbox', { name: '存到此瀏覽器' }),
		create: page.getByRole('button', { name: '製作圖卡' }),
		sample: page.getByRole('button', { name: '試用範例' })
	};
}

const card = (page: Page) => page.getByAltText(/(?:^|\D)5(?:\.0+)? 公里的分享圖/);
const back = (page: Page) => page.getByRole('link', { name: '返回', exact: true });

async function fillRun(page: Page) {
	const f = form(page);
	await f.distance.fill('5');
	await f.minutes.fill('26');
	await f.seconds.fill('40');
	await expect(f.pace).toBeVisible();
}

// 只讀現有資料庫，避免測試自己建立空白的 trace-device。
const records = (page: Page) => page.evaluate(async () => {
	if (!(await indexedDB.databases()).some(db => db.name === 'trace-device')) return {};
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open('trace-device');
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	try {
		const rows = await Promise.all(Array.from(db.objectStoreNames, name =>
			new Promise<[string, unknown[]]>((resolve, reject) => {
				const request = db.transaction(name).objectStore(name).getAll();
				request.onsuccess = () => resolve([name, request.result]);
				request.onerror = () => reject(request.error);
			})
		));
		return Object.fromEntries(rows);
	} finally { db.close(); }
});

async function expectNoRecords(page: Page) {
	expect(Object.values(await records(page)).flat()).toHaveLength(0);
	expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
}

test('免登入手動製作，返回保留配速與草稿，重整清空，沒有外傳或儲存', async ({ page, context, baseURL }) => {
	const unexpected: string[] = [];
	context.on('request', request => {
		const url = new URL(request.url());
		if (request.method() !== 'GET' || url.origin !== baseURL || url.pathname.startsWith('/api/') ||
			(url.search && url.search !== '?device')) {
			unexpected.push(request.url());
		}
	});
	await page.goto('/');
	const f = form(page);
	await expect(f.distance).toHaveValue('');
	await expect(page.locator('input[type=password]')).toHaveCount(0);
	await expect(f.save).not.toBeChecked();
	await fillRun(page);
	await f.create.click();
	await expect(card(page)).toBeVisible();
	await expectNoRecords(page);
	await back(page).click();
	await expect(f.distance).toHaveValue(/^5(?:\.0+)?$/);
	await expect(f.minutes).toHaveValue('26');
	await expect(f.seconds).toHaveValue('40');
	await expect(f.pace).toBeVisible();
	await expectNoRecords(page);
	await page.reload();
	await expect(f.distance).toHaveValue('');
	await expect(f.pace).toHaveCount(0);
	await expect(f.save).not.toBeChecked();
	await expectNoRecords(page);
	expect(unexpected).toEqual([]);
});

test('空白與秒數 60 都不能製作或儲存，修正秒數後才能進編輯器', async ({ page }) => {
	await page.goto('/');
	const f = form(page);
	await expect(f.create).toBeVisible();
	async function rejectInvalid() {
		if (await f.create.isEnabled()) await f.create.click();
		await expect(page).toHaveURL('/');
		await expect(f.distance).toBeVisible();
		await expect(back(page)).toHaveCount(0);
		await expectNoRecords(page);
	}
	await rejectInvalid();
	await f.distance.fill('5');
	await f.minutes.fill('26');
	await f.seconds.fill('60');
	await f.save.check();
	await rejectInvalid();
	await f.seconds.fill('40');
	await expect(f.pace).toBeVisible();
	await f.create.click();
	await expect(card(page)).toBeVisible();
});

test('勾選後按製作才存一筆手動紀錄，重整後仍在此瀏覽器', async ({ page }) => {
	await page.goto('/');
	const f = form(page);
	await fillRun(page);
	await f.save.check();
	await expectNoRecords(page);
	await f.create.click();
	await expect(card(page)).toBeVisible();
	const saved = {
		manualRuns: [expect.objectContaining({ source: 'manual', distanceMeters: 5000, durationSeconds: 1600 })],
		fileRuns: [], shapes: []
	};
	await expect.poll(() => records(page)).toMatchObject(saved);
	await back(page).click();
	await expect(f.distance).toBeVisible();
	await page.reload();
	await expect(f.distance).toBeVisible();
	expect(await records(page)).toMatchObject(saved);
	await f.distance.fill('7');
	await expect(page.getByRole('navigation').getByRole('link', { name: '分享這趟' })).toHaveCount(0);
	await page.getByRole('link', { name: '分享這趟' }).click();
	await expect(card(page)).toBeVisible();
	await back(page).click();
	await expect(f.distance).toHaveValue('7');
});

test('瀏覽器拒絕儲存時，取消勾選仍能製作圖卡', async ({ page }) => {
	await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined }); });
	await page.goto('/');
	const f = form(page);
	await fillRun(page);
	await f.save.check();
	await f.create.click();
	await expect(page.getByText(/無法儲存，取消勾選/)).toBeVisible();
	await f.save.uncheck();
	await f.create.click();
	await expect(card(page)).toBeVisible();
});

test('試用範例直接開啟有路線的五公里圖卡，保留原草稿且不沿用儲存選擇', async ({ page }) => {
	await page.goto('/');
	const f = form(page);
	await f.distance.fill('8.25');
	await f.hours.fill('1');
	await f.minutes.fill('12');
	await f.seconds.fill('34');
	await f.save.check();
	await f.sample.click();
	await expect(card(page)).toBeVisible();
	await expect(page.getByText(/範例/).first()).toBeVisible();
	await expect(page.getByRole('button', { name: /起終點各隱藏 \d+ m/ })).toBeVisible();
	await expectNoRecords(page);
	await back(page).click();
	await expect(f.distance).toHaveValue('8.25');
	await expect(f.hours).toHaveValue(/^0?1$/);
	await expect(f.minutes).toHaveValue('12');
	await expect(f.seconds).toHaveValue('34');
	await expectNoRecords(page);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 1280, height: 800 }]) {
	test.describe(`${viewport.width}px 首頁`, () => {
		test.use({ viewport, isMobile: viewport.width === 320, hasTouch: viewport.width === 320 });
		test('首屏能輸入距離和時間，顯示配速後也不會橫向溢出', async ({ page }) => {
			await page.goto('/');
			const f = form(page);
			await expect(f.distance).toHaveValue('');
			await page.evaluate(() => document.fonts.ready.then(() => true));
			for (const input of [f.distance, f.hours, f.minutes, f.seconds]) {
				await expect(input).toBeInViewport({ ratio: 0.99 });
			}
			const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			expect(await overflow()).toBeLessThanOrEqual(1);
			await fillRun(page);
			await expect(f.create).toBeEnabled();
			expect(await overflow()).toBeLessThanOrEqual(1);
		});
	});
}
