// Real browsers for e2e/devices/smoke.mjs on BrowserStack, chosen from
// internachi/www's browserslist (Chrome 109+, Safari and iOS 15.6+) and
// nachi.org checkout traffic in Plausible. Names and versions must match
// https://www.browserstack.com/list-of-browsers-and-platforms/automate.
export const platforms = [
	// iPhone and iPad: 30% of checkout visitors. Every iOS browser is WebKit.
	{ name: 'iPhone 13, iOS 15', browserName: 'safari', options: { deviceName: 'iPhone 13', osVersion: '15', realMobile: 'true' } },
	{ name: 'iPhone 14, iOS 16', browserName: 'safari', options: { deviceName: 'iPhone 14', osVersion: '16', realMobile: 'true' } },
	{ name: 'iPhone 15, iOS 17', browserName: 'safari', options: { deviceName: 'iPhone 15', osVersion: '17', realMobile: 'true' } },
	{ name: 'iPhone 16, iOS 18', browserName: 'safari', options: { deviceName: 'iPhone 16', osVersion: '18', realMobile: 'true' } },
	{ name: 'iPhone 17, iOS 26', browserName: 'safari', options: { deviceName: 'iPhone 17', osVersion: '26', realMobile: 'true' } },
	{ name: 'iPad 9th, iOS 18', browserName: 'safari', options: { deviceName: 'iPad 9th', osVersion: '18', realMobile: 'true' } },
	// Mac Safari: the oldest www supports, and the current one.
	{ name: 'Safari 15.6, macOS Monterey', browserName: 'safari', browserVersion: '15.6', options: { os: 'OS X', osVersion: 'Monterey' } },
	{ name: 'Safari, macOS Tahoe', browserName: 'safari', options: { os: 'OS X', osVersion: 'Tahoe' } },
	// Chromium: Chrome and Edge are 62% of checkout visitors.
	{ name: 'Chrome 109, Windows 10', browserName: 'chrome', browserVersion: '109.0', options: { os: 'Windows', osVersion: '10' } },
	{ name: 'Edge, Windows 11', browserName: 'edge', browserVersion: 'latest', options: { os: 'Windows', osVersion: '11' } },
	{ name: 'Chrome, Galaxy S24, Android 14', browserName: 'chrome', options: { deviceName: 'Samsung Galaxy S24', osVersion: '14.0', realMobile: 'true' } },
	// Firefox is 2% of checkout visitors; ESR 115 is its largest old version.
	{ name: 'Firefox 115 ESR, Windows 10', browserName: 'firefox', browserVersion: '115.0', options: { os: 'Windows', osVersion: '10' } },
];
