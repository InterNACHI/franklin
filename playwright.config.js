import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4180);
const ci = !!process.env.CI;

// One project per engine and device class that nachi.org checkout traffic
// uses (Plausible, last 6 months): desktop Chrome and Edge (Chromium),
// Safari on macOS, iPhone (every iOS browser and in-app webview is WebKit),
// Android Chrome and Samsung Internet (Chromium), and Firefox.
// Playwright ships one current build of each engine, so older versions,
// down to the Chrome 109 and Safari 15.6 that internachi/www supports, are
// left to the BrowserStack check in e2e/devices.
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	forbidOnly: ci,
	retries: ci ? 1 : 0,
	reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://127.0.0.1:${ port }`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},
	webServer: {
		command: 'node e2e/serve.mjs',
		url: `http://127.0.0.1:${ port }/franklin/`,
		env: { PORT: String(port) },
		reuseExistingServer: !ci,
	},
	projects: [
		{ name: 'chromium', use: devices['Desktop Chrome'] },
		{ name: 'firefox', use: devices['Desktop Firefox'] },
		{ name: 'webkit', use: devices['Desktop Safari'] },
		{ name: 'iphone', use: devices['iPhone 15'] },
		{ name: 'android', use: devices['Pixel 7'] },
	],
});
