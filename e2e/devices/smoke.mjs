// Checks the checkout fixture on real devices and old browsers that
// Playwright can't run: real iPhones back to iOS 15, Safari 15.6, Chrome 109,
// and Firefox ESR, on BrowserStack Automate over WebDriver.
//
//   BROWSERSTACK_USERNAME=… BROWSERSTACK_ACCESS_KEY=… node e2e/devices/smoke.mjs
//
// Without credentials it runs the same checks in local headless Chrome, to
// try changes to this script. Run `npm run build` first. Exits 1 if any
// platform fails.
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Local } from 'browserstack-local';
import { Builder, By, until } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';
import { platforms } from './platforms.mjs';

const user = process.env.BROWSERSTACK_USERNAME;
const key = process.env.BROWSERSTACK_ACCESS_KEY;
const remote = !!(user && key);
const port = Number(process.env.E2E_PORT ?? 4180);
// BrowserStack Local routes bs-local.com to this machine; iOS can't reach it
// through "localhost".
const origin = `http://${ remote ? 'bs-local.com' : '127.0.0.1' }:${ port }`;
const build = process.env.BROWSERSTACK_BUILD ?? `franklin ${ new Date().toISOString().slice(0, 10) }`;
const localIdentifier = `franklin-${ process.pid }`;

const field = name => By.css(`[name="shipping[${ name }]"]`);

async function smoke(driver) {
	const js = (script, ...args) => driver.executeScript(script, ...args);
	const type = async (name, text) => {
		const input = await driver.findElement(field(name));
		await input.clear();
		await input.sendKeys(text);
	};
	// Choosing an option through the native picker differs on every device,
	// so set it and fire the event the picker would.
	const choose = (name, value) => js(`
		const select = document.querySelector('select[name="shipping[${ name }]"]');
		select.value = arguments[0];
		select.dispatchEvent(new Event('change', { bubbles: true }));
	`, value);
	const blur = name => js(`document.querySelector('[name="shipping[${ name }]"]').blur();`);
	const value = name => js(`return document.querySelector('[name="shipping[${ name }]"]').value;`);
	const errors = () => js('return window.pageErrors.concat(window.franklinErrors);');
	const check = (ok, message) => {
		if (!ok) {
			throw new Error(message);
		}
	};

	// ?cache lets the browser keep the page in its back/forward cache, which
	// Playwright turns off, so Back here tests a bfcache restore where the
	// browser offers one.
	await driver.get(`${ origin }/fixtures/checkout.html?cache`);
	try {
		await driver.wait(until.elementLocated(By.css('franklin-address[enhanced]')), 20000);
	} catch {
		throw new Error(`the element never upgraded the fallback; page errors: ${ JSON.stringify(await errors()) }`);
	}

	await choose('country', 'NL');
	await driver.wait(until.elementLocated(By.css('label[for="franklin-shipping-postal_code"]')), 5000);
	await type('postal_code', '5482kl');
	await blur('postal_code');
	check('5482 KL' === await value('postal_code'), `NL postcode became "${ await value('postal_code') }", not "5482 KL"`);

	await choose('country', 'US');
	await driver.wait(until.elementLocated(By.css('select[name="shipping[administrative_area]"] option[value="CO"]')), 5000);
	await type('address1', '1750 30th St');
	await type('locality', 'Boulder');
	await choose('administrative_area', 'CO');
	await type('postal_code', '9501');
	await blur('postal_code');
	const message = await js('return document.querySelector(\'[name="shipping[postal_code]"]\').validationMessage;');
	check(/Enter a valid ZIP Code/.test(message), `a malformed ZIP showed "${ message }"`);
	await type('postal_code', '80301');
	await blur('postal_code');

	check(0 === (await errors()).length, `page errors: ${ JSON.stringify(await errors()) }`);

	await driver.findElement(By.id('place-order')).click();
	await driver.wait(until.urlContains('received.html'), 15000);
	const sent = Object.fromEntries(new URL(await driver.getCurrentUrl()).searchParams);
	const expected = { country: 'US', address1: '1750 30th St', locality: 'Boulder', administrative_area: 'CO', postal_code: '80301' };
	for (const [name, want] of Object.entries(expected)) {
		check(sent[`shipping[${ name }]`] === want, `submitted shipping[${ name }]="${ sent[`shipping[${ name }]`] }", not "${ want }"`);
	}

	await driver.navigate().back();
	await driver.wait(until.elementLocated(By.css('franklin-address[enhanced]')), 20000);
	await driver.wait(async () => '1750 30th St' === await value('address1'), 5000)
		.catch(async () => check(false, `after Back, the street was "${ await value('address1') }"`));
	return { bfcache: await js('return window.restoredFromCache;') };
}

async function session(platform) {
	if (!remote) {
		return new Builder().forBrowser('chrome').setChromeOptions(new chrome.Options().addArguments('--headless=new')).build();
	}
	return new Builder()
		.usingServer('https://hub-cloud.browserstack.com/wd/hub')
		.withCapabilities({
			browserName: platform.browserName,
			...(platform.browserVersion ? { browserVersion: platform.browserVersion } : {}),
			'bstack:options': {
				...platform.options,
				userName: user,
				accessKey: key,
				projectName: 'Franklin',
				buildName: build,
				sessionName: platform.name,
				local: 'true',
				localIdentifier,
				consoleLogs: 'errors',
			},
		})
		.build();
}

async function run(platform) {
	let driver;
	let result;
	try {
		driver = await session(platform);
		result = { platform: platform.name, ok: true, ...await smoke(driver) };
	} catch (error) {
		result = { platform: platform.name, ok: false, error: error.message.split('\n')[0] };
	}
	if (driver && remote) {
		const status = { status: result.ok ? 'passed' : 'failed', reason: result.error ?? '' };
		await driver.executeScript(`browserstack_executor: ${ JSON.stringify({ action: 'setSessionStatus', arguments: status }) }`).catch(() => {});
	}
	await driver?.quit().catch(() => {});
	return result;
}

const server = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url))], { env: { ...process.env, PORT: String(port) }, stdio: 'inherit' });
const tunnel = new Local();
try {
	if (remote) {
		await promisify(tunnel.start.bind(tunnel))({ key, localIdentifier, forceLocal: true });
	}
	const queue = remote ? [...platforms] : [{ name: 'Local headless Chrome' }];
	const results = [];
	// The open-source plan allows 5 sessions at once.
	const parallel = Number(process.env.BROWSERSTACK_PARALLELS ?? 5);
	await Promise.all(Array.from({ length: parallel }, async () => {
		for (let platform; (platform = queue.shift());) {
			const result = await run(platform);
			console.log(`${ result.ok ? 'pass' : 'FAIL' }  ${ result.platform }${ result.ok ? `, Back ${ result.bfcache ? 'from' : 'without' } bfcache` : `: ${ result.error }` }`);
			results.push(result);
		}
	}));
	process.exitCode = results.every(result => result.ok) ? 0 : 1;
	if (process.env.GITHUB_STEP_SUMMARY) {
		const rows = results.map(result => `| ${ result.platform } | ${ result.ok ? 'pass' : `**fail**: ${ result.error }` } | ${ result.ok ? (result.bfcache ? 'yes' : 'no') : '' } |`);
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
			'| Platform | Result | Back restored from bfcache |', '| --- | --- | --- |', ...rows, '',
			'Selects are set by script, not through each device\'s native picker, so a pass does not show that the pickers work.', '',
		].join('\n'));
	}
} finally {
	if (remote) {
		await promisify(tunnel.stop.bind(tunnel))().catch(() => {});
	}
	server.kill();
}
