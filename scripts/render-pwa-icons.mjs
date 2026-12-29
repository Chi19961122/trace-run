import { chromium } from '@playwright/test';
import { copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL('../static/icons/' + name, import.meta.url));
const ink = '#152030', coral = '#f4513c', white = '#ffffff';

// TRACE 斜體 T 與終點。一般圖示有圓角，iOS 與 Android 自行裁切底色。
// Android 的前景收進中心半徑 40% 的安全圓，避免不同啟動器切掉筆畫。
function icon({ bg = ink, letter = white, dot = coral, radius = 112, maskable = false, viewBox = '0 0 512 512' } = {}) {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="TRACE">
${bg ? `  <rect width="512" height="512" rx="${radius}" fill="${bg}"/>\n` : ''}  <g${maskable ? ' transform="translate(256 256) scale(.83) translate(-256 -256)"' : ''}>
    <path d="M115 108H438L419 185H305L250 405H158L213 185H96Z" fill="${letter}"/>
    <circle cx="335" cy="354" r="49" fill="${dot}"/>
  </g>
</svg>
`;
}

const app = icon(), maskable = icon({ radius: 0, maskable: true });
const variants = {
	'icon.svg': app,
	'icon-maskable.svg': maskable,
	'favicon.svg': app,
	'trace.svg': app,
	'icon-light.svg': icon({ bg: white, letter: ink }),
	'icon-accent.svg': icon({ bg: coral, dot: ink }),
	'icon-mono.svg': icon({ bg: null, letter: 'currentColor', dot: 'currentColor' }),
	'mark.svg': icon({ bg: null, viewBox: '94 83 346 346' })
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL });
try {
	for (const [name, svg] of Object.entries(variants)) await writeFile(file(name), svg);
	const page = await browser.newPage();
	for (const [name, size, svg] of [
		['favicon-32.png', 32, app],
		['apple-touch-icon-180.png', 180, icon({ radius: 0 })],
		['icon-192.png', 192, app],
		['icon-512.png', 512, app],
		['icon-maskable-512.png', 512, maskable]
	]) {
		await page.setViewportSize({ width: size, height: size });
		await page.setContent(`<style>body{margin:0}svg{display:block;width:100%}</style>${svg}`);
		await page.screenshot({ path: file(name), omitBackground: true });
	}
	// 舊版離線快取忽略網址參數。新入口改用新路徑，舊安裝仍能取得更新。
	for (const size of [192, 512]) await copyFile(file(`icon-${size}.png`), file(`trace-${size}.png`));
	await copyFile(file('../manifest.webmanifest'), file('../trace.webmanifest'));
} finally {
	await browser.close();
}
