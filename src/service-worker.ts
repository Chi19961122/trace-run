/// <reference lib="webworker" />

import { build, files, prerendered, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const CACHE_PREFIX = 'trace-device-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${version}`;
const PRECACHE_URLS = [...new Set([...build, ...files, ...prerendered])];
const PRECACHE_PATHS = new Set(PRECACHE_URLS.map((url) => new URL(url, worker.location.origin).pathname));

function cacheable(response: Response): boolean {
	return response.ok && (response.type === 'basic' || response.type === 'default');
}

async function cacheFirst(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE_NAME);
	// 只有同源、建置時列出的固定資源會進來。模組載入與預先下載的 Origin
	// 可能不同，伺服器若送 Vary: Origin，離線重開時就會漏掉已下載的 JS。
	const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
	if (cached) return cached;

	const response = await fetch(request);
	if (cacheable(response)) await cache.put(request, response.clone());
	return response;
}

async function navigationWithRefresh(event: FetchEvent): Promise<Response> {
	const { request } = event;
	const cache = await caches.open(CACHE_NAME);
	const cached =
		(await cache.match(request, { ignoreSearch: true })) ??
		(await cache.match('/', { ignoreSearch: true }));
	// 導覽只更新共用頁面，不把單趟編號或查詢參數寫進離線快取。
	const path = new URL(request.url).pathname;
	const network = fetch(path).then(async (response) => {
		if (cacheable(response)) await cache.put(path, response.clone());
		return response;
	});

	// 導覽先回應離線殼層，同時在背景刷新 HTML；下次開啟即可取得最新版。
	if (cached) {
		event.waitUntil(network.then(() => undefined).catch(() => undefined));
		return cached;
	}

	try {
		return await network;
	} catch {
		return new Response('目前離線，請在曾開啟過 App 後再試一次。', {
			status: 503,
			headers: { 'Content-Type': 'text/plain; charset=utf-8' }
		});
	}
}

worker.addEventListener('install', (event) => {
	// 新版 worker 先完整下載資源並保持 waiting，等舊版分頁自然關閉後才接管。
	// 這能避免仍在使用舊版 hashed chunks 的頁面被更新中途切斷。
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)));
});

worker.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
						.map((key) => caches.delete(key))
				)
			)
	);
});

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== worker.location.origin) return;

	if (request.mode === 'navigate' && PRECACHE_PATHS.has(url.pathname)) {
		event.respondWith(navigationWithRefresh(event));
		return;
	}

	if (PRECACHE_PATHS.has(url.pathname)) event.respondWith(cacheFirst(request));
});
