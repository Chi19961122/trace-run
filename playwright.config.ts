import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4174';

export default defineConfig({
	testDir: './tests/public',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	workers: 3,
	use: {
		baseURL, locale: 'zh-TW', timezoneId: 'Asia/Taipei',
		browserName: 'chromium', channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL,
		viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
		trace: 'retain-on-failure', screenshot: 'only-on-failure'
	},
	webServer: {
		command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
		url: baseURL,
		timeout: 120_000
	}
});
