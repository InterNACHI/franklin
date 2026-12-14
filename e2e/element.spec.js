import { expect, test } from './test.js';

// <franklin-address> on a page whose server rendered real inputs inside it.
// Every case ends with the same check: the form submits the address.

const submitted = async page => {
	await page.waitForURL(/received\.html/);
	return Object.fromEntries(new URL(page.url()).searchParams);
};

const fillUS = async page => {
	await page.getByLabel(/^Address \*/).fill('1750 30th St');
	await page.getByLabel(/^City/).fill('Boulder');
	const state = page.getByLabel(/^State/);
	if ('SELECT' === await state.evaluate(el => el.tagName)) {
		await state.selectOption('CO');
	} else {
		await state.fill('CO');
	}
	await page.getByLabel(/^ZIP|^Zip/i).fill('80301');
};

const enhanced = page => expect(page.locator('franklin-address select[name="shipping[administrative_area]"]')).toBeVisible();

const expectAddress = async page => {
	await page.locator('#place-order').click();
	expect(await submitted(page)).toMatchObject({
		'shipping[country]': 'US',
		'shipping[address1]': '1750 30th St',
		'shipping[locality]': 'Boulder',
		'shipping[administrative_area]': 'CO',
		'shipping[postal_code]': '80301',
	});
};

test.describe('enhanced', () => {
	test('upgrades the server inputs and submits the address', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await expect(page.locator('[name="shipping[address1]"]')).toHaveCount(1);
		await fillUS(page);
		await expectAddress(page);
	});

	test('normalizes a Dutch postcode on blur', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await page.locator('[name="shipping[country]"]').selectOption('NL');
		const postcode = page.locator('[name="shipping[postal_code]"]');
		await postcode.fill('5482kl');
		await postcode.blur();
		await expect(postcode).toHaveValue('5482 KL');
	});

	test('the browser rejects a malformed ZIP code with Franklin\'s message', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await fillUS(page);
		const zip = page.locator('[name="shipping[postal_code]"]');
		await zip.fill('9501');
		await zip.blur();
		await page.locator('#place-order').click();
		await expect(page).toHaveURL(/checkout\.html/);
		expect(await zip.evaluate(el => el.validationMessage)).toMatch(/Enter a valid ZIP Code, such as/);
	});

	test('loads Chilean comunas as a list after a region is picked', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await page.locator('[name="shipping[country]"]').selectOption('CL');
		// The region list loads with Chile's file; until then the field is text.
		await page.locator('select[name="shipping[administrative_area]"]').selectOption('RM');
		await expect(page.locator('select[name="shipping[locality]"]')).toBeVisible();
	});

	test.describe('Japanese', () => {
		test.use({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });

		test('translates country names with Intl.DisplayNames', async ({ page }) => {
			await page.goto('/fixtures/checkout.html');
			await page.locator('franklin-address').evaluate(el => el.setAttribute('locale', 'ja'));
			await expect(page.locator('[name="shipping[country]"] option[value="JP"]')).toHaveText('日本');
		});
	});
});

test.describe('fallback', () => {
	test.describe('JavaScript off', () => {
		test.use({ javaScriptEnabled: false });

		test('the server inputs submit', async ({ page }) => {
			await page.goto('/fixtures/checkout.html');
			await fillUS(page);
			await expectAddress(page);
		});
	});

	test.describe('script fails to load', () => {
		test.use({ allowedErrors: [/Failed to load|element\.js|net::|Load failed|NS_ERROR|blocked/i] });

		test('the server inputs submit', async ({ page }) => {
			await page.route('**/dist/element.js', route => route.abort());
			await page.goto('/fixtures/checkout.html');
			await fillUS(page);
			await expectAddress(page);
		});
	});

	test('no custom element support: the server inputs submit', async ({ page }) => {
		await page.addInitScript(() => delete window.customElements);
		await page.goto('/fixtures/checkout.html');
		await fillUS(page);
		await expectAddress(page);
	});

	test('keeps what the customer typed before the script arrived', async ({ page }) => {
		let release;
		const held = new Promise(resolve => (release = resolve));
		await page.route('**/dist/element.js', async route => {
			await held;
			await route.continue();
		});
		await page.goto('/fixtures/checkout.html', { waitUntil: 'domcontentloaded' });
		await page.getByLabel(/^Address \*/).fill('1750 30th St');
		await page.getByLabel(/^City/).fill('Boulder');
		release();
		await enhanced(page);
		await expect(page.locator('[name="shipping[address1]"]')).toHaveValue('1750 30th St');
		await expect(page.locator('[name="shipping[locality]"]')).toHaveValue('Boulder');
	});

	test('a classic script in <head> renders one set of fields', async ({ page }) => {
		await page.goto('/fixtures/checkout.html?load=head-classic');
		await enhanced(page);
		await expect(page.locator('[name="shipping[address1]"]')).toHaveCount(1);
		await fillUS(page);
		await expectAddress(page);
	});

	// Back after submitting reloads the page unless the browser kept it in
	// its back/forward cache, which a no-store response like this one
	// prevents. The browser then restores the form only into controls that
	// match the ones it saved.
	for (const [fixture, markup] of [['checkout.html', 'hand-written'], ['checkout-rendered.html', 'renderAddressHTML()']]) {
		test(`back from the next page keeps the address, with ${ markup } server markup`, async ({ page }) => {
			await page.goto(`/fixtures/${ fixture }`);
			await enhanced(page);
			await fillUS(page);
			await page.locator('#place-order').click();
			await submitted(page);
			await page.goBack();
			await enhanced(page);
			await expect(page.locator('[name="shipping[address1]"]')).toHaveValue('1750 30th St');
			await expect(page.locator('[name="shipping[address1]"]')).toHaveCount(1);
			await expectAddress(page);
		});
	}

	test('a new visit after submitting starts empty', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await fillUS(page);
		await page.locator('#place-order').click();
		await submitted(page);
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await expect(page.locator('[name="shipping[address1]"]')).toHaveValue('');
	});

	test.describe('Chile\'s region file fails to load', () => {
		test.use({ allowedErrors: [/Failed to load|net::|Load failed|NS_ERROR|import|module/i] });

		test('region and commune stay text inputs that submit', async ({ page }) => {
			await page.route(/\/dist\/CL-[^/]*\.js$/, route => route.abort());
			await page.goto('/fixtures/checkout.html');
			await enhanced(page);
			await page.locator('[name="shipping[country]"]').selectOption('CL');
			await page.locator('input[name="shipping[administrative_area]"]').fill('Región Metropolitana');
			await page.locator('input[name="shipping[locality]"]').fill('Santiago');
			await page.locator('[name="shipping[address1]"]').fill('Av. Providencia 1234');
			expect(await page.evaluate(() => window.franklinErrors)).toEqual([]);
			await page.locator('#place-order').click();
			expect(await submitted(page)).toMatchObject({
				'shipping[country]': 'CL',
				'shipping[administrative_area]': 'Región Metropolitana',
				'shipping[locality]': 'Santiago',
			});
		});
	});
});
