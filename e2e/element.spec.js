import { expect, test } from './test.js';

// <franklin-address> on a page whose server rendered real inputs inside it.
// Every case ends with the same check: the form submits the address.

const submitted = async page => {
	// A blocked submit fails fast instead of waiting out the test.
	await page.waitForURL(/received\.html/, { timeout: 5000 });
	return Object.fromEntries(new URL(page.url()).searchParams);
};

const fillUS = async page => {
	await page.getByLabel(/^Address( \*)?$/).fill('1750 30th St');
	await page.getByLabel(/^City/).fill('Boulder');
	const state = page.getByLabel(/^State/);
	if ('SELECT' === await state.evaluate(el => el.tagName)) {
		await state.selectOption('CO');
	} else {
		await state.fill('CO');
	}
	await page.getByLabel(/^ZIP|^Zip/i).fill('80301');
};

// Serves a fixture with its markup changed, as a different server would
// render it.
const rewrite = (page, url, change) => page.route(url, async route => {
	const response = await route.fetch();
	await route.fulfill({ response, body: change(await response.text()) });
});

const submit = async (page, fields) => {
	await page.locator('#place-order').click();
	expect(await submitted(page)).toMatchObject(Object.fromEntries(Object.entries(fields).map(([name, value]) => [`shipping[${ name }]`, value])));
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
		await page.getByLabel(/^Address( \*)?$/).fill('1750 30th St');
		await page.getByLabel(/^City/).fill('Boulder');
		release();
		await enhanced(page);
		await expect(page.locator('[name="shipping[address1]"]')).toHaveValue('1750 30th St');
		await expect(page.locator('[name="shipping[locality]"]')).toHaveValue('Boulder');
	});

	// Browser autofill can set values without the input events typing fires,
	// and may fill a region text field with a code.
	test('keeps what autofill put in the fields before the script arrived', async ({ page }) => {
		let release;
		const held = new Promise(resolve => (release = resolve));
		await page.route('**/dist/element.js', async route => {
			await held;
			await route.continue();
		});
		await page.goto('/fixtures/checkout.html', { waitUntil: 'domcontentloaded' });
		await page.evaluate(() => {
			const set = (name, value) => (document.querySelector(`[name="shipping[${ name }]"]`).value = value);
			set('address1', '1750 30th St');
			set('locality', 'Boulder');
			set('administrative_area', 'CO');
			set('postal_code', '80301');
		});
		release();
		await enhanced(page);
		await expect(page.locator('select[name="shipping[administrative_area]"]')).toHaveValue('CO');
		await expectAddress(page);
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

	test.describe('a render fails after the upgrade', () => {
		test.use({ allowedErrors: [/injected render failure/] });

		test('plain fields that submit replace it', async ({ page }) => {
			await page.goto('/fixtures/checkout.html');
			await enhanced(page);
			// The next replaceChildren() call, the element swapping in the
			// country's fields, throws once.
			await page.evaluate(() => {
				const original = Element.prototype.replaceChildren;
				Element.prototype.replaceChildren = function () {
					Element.prototype.replaceChildren = original;
					throw new Error('injected render failure');
				};
			});
			await page.locator('[name="shipping[country]"]').selectOption('GB');
			await expect.poll(() => page.evaluate(() => window.franklinErrors.length)).toBe(1);
			await expect(page.locator('franklin-address')).not.toHaveAttribute('enhanced');
			await page.locator('[name="shipping[address1]"]').fill('10 Downing St');
			await page.locator('[name="shipping[locality]"]').fill('London');
			await page.locator('[name="shipping[postal_code]"]').fill('SW1A 2AA');
			await submit(page, { country: 'GB', address1: '10 Downing St', locality: 'London', postal_code: 'SW1A 2AA' });
		});
	});
});

// These cover package bugs reported to the 1.0 build thread. test()
// keeps CI green until each fix lands, then flags the test to switch back
// to test().
test.describe('server markup that differs from the element\'s', () => {
	// The server already chose the region, so the customer leaves it alone;
	// picking one would re-render the form and hide the bug.
	const withRegion = encodeURIComponent('{"country":"US","administrative_area":"CO"}');
	const fillRest = async page => {
		await page.getByLabel(/^Address( \*)?$/).fill('1750 30th St');
		await page.getByLabel(/^City/).fill('Boulder');
		await page.getByLabel(/^ZIP/i).fill('80301');
	};

	test('control: matching markup with a prefilled region submits it', async ({ page }) => {
		await page.goto(`/fixtures/checkout-rendered.html?value=${ withRegion }`);
		await enhanced(page);
		await fillRest(page);
		await submit(page, { country: 'US', administrative_area: 'CO' });
	});

	test.describe('with detection on, in London', () => {
		test.use({ timezoneId: 'Europe/London' });

		test('keeps the server\'s country', async ({ page }) => {
			await rewrite(page, '**/fixtures/checkout-rendered.html*', html => html.replace(' autodetect="off"', ''));
			await page.goto(`/fixtures/checkout-rendered.html?value=${ withRegion }`);
			await enhanced(page);
			await fillRest(page);
			await submit(page, { country: 'US', administrative_area: 'CO' });
		});
	});

	test('keeps the server\'s country when the element lists preferred countries', async ({ page }) => {
		await rewrite(page, '**/fixtures/checkout-rendered.html*', html => html.replace('<franklin-address ', '<franklin-address preferred-countries="CA,US" '));
		await page.goto(`/fixtures/checkout-rendered.html?value=${ withRegion }`);
		await enhanced(page);
		await fillRest(page);
		await submit(page, { country: 'US', administrative_area: 'CO' });
	});

	test('keeps the server\'s region when its option labels differ', async ({ page }) => {
		await rewrite(page, '**/fixtures/checkout-rendered.html*', html => html.replace(/>([^<>]+)<\/option>/g, (all, label) => `>${ label } (server)</option>`));
		await page.goto(`/fixtures/checkout-rendered.html?value=${ withRegion }`);
		await enhanced(page);
		await fillRest(page);
		await submit(page, { country: 'US', administrative_area: 'CO' });
	});
});

test.describe('filling fields in page order', () => {
	test('Brazil: the city typed before the state is kept', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await page.locator('[name="shipping[country]"]').selectOption('BR');
		await expect(page.locator('select[name="shipping[administrative_area]"]')).toBeVisible();
		await page.locator('[name="shipping[address1]"]').fill('Rua Barão de Jaguara 1000');
		await page.locator('[name="shipping[sublocality]"]').fill('Centro');
		await page.locator('[name="shipping[locality]"]').fill('Campinas');
		await page.locator('[name="shipping[administrative_area]"]').selectOption('SP');
		await page.locator('[name="shipping[postal_code]"]').fill('13015-002');
		await submit(page, { country: 'BR', locality: 'Campinas', administrative_area: 'SP' });
	});

	test('Colombia: a postal code entered before the department is corrected stays valid', async ({ page }) => {
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await page.locator('[name="shipping[country]"]').selectOption('CO');
		await expect(page.locator('select[name="shipping[administrative_area]"]')).toBeVisible();
		await page.locator('[name="shipping[address1]"]').fill('Calle 10 # 40-20');
		await page.locator('[name="shipping[locality]"]').fill('Medellín');
		await page.locator('[name="shipping[administrative_area]"]').selectOption('DC');
		const postcode = page.locator('[name="shipping[postal_code]"]');
		await postcode.fill('050001');
		await postcode.blur();
		await page.locator('[name="shipping[administrative_area]"]').selectOption('ANT');
		await submit(page, { country: 'CO', administrative_area: 'ANT', postal_code: '050001' });
	});
});

test.describe('the docs page for the element', () => {
	test.use({ timezoneId: 'America/New_York' });

	test('registers the element and submits its fields', async ({ page }) => {
		await page.goto('/franklin/element.html');
		await expect(page.locator('franklin-address[enhanced]')).toBeAttached();
		await expect(page.locator('[name="shipping[country]"]')).toHaveValue('US');
		await page.locator('[name="shipping[address1]"]').fill('1750 30th St');
		await page.locator('[name="shipping[address1]"]').blur();
		await expect(page.locator('#output')).toContainText('"shipping[address1]": "1750 30th St"');
	});
});

test.describe('element attributes', () => {
	test('preferred countries come first, followed by a divider', async ({ page }) => {
		await rewrite(page, '**/fixtures/checkout.html', html => html.replace('<franklin-address ', '<franklin-address preferred-countries="CA,GB" '));
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		const country = page.locator('[name="shipping[country]"]');
		const children = await country.evaluate(select => [...select.children].slice(0, 4).map(child => child.tagName + ':' + (child.value ?? '')));
		expect(children.slice(0, 2).map(child => child.split(':')[1]).sort()).toEqual(['CA', 'GB']);
		expect(children[2]).toBe('HR:');
		// The divider is not an option, so it can't be chosen or submitted.
		expect(await country.evaluate(select => [...select.options].every(option => option.value))).toBe(true);
		await country.selectOption('GB');
		await page.locator('[name="shipping[address1]"]').fill('10 Downing St');
		await page.locator('[name="shipping[locality]"]').fill('London');
		await page.locator('[name="shipping[postal_code]"]').fill('SW1A 2AA');
		await submit(page, { country: 'GB', postal_code: 'SW1A 2AA' });
	});

	test('class-names keeps the site\'s classes when the fields are rebuilt', async ({ page }) => {
		await rewrite(page, '**/fixtures/checkout.html', html => html.replace('<franklin-address ', `<franklin-address class-names='{"input":"site-input","select":"site-select","label":"site-label"}' `));
		await page.goto('/fixtures/checkout.html');
		await enhanced(page);
		await page.locator('[name="shipping[country]"]').selectOption('GB');
		await expect(page.locator('[name="shipping[locality]"]')).toHaveClass(/(^| )franklin__input( |$)/);
		await expect(page.locator('[name="shipping[locality]"]')).toHaveClass(/(^| )site-input( |$)/);
		await expect(page.locator('[name="shipping[country]"]')).toHaveClass(/(^| )site-select( |$)/);
		await expect(page.locator('label[for="franklin-shipping-postal_code"]')).toHaveClass(/(^| )site-label( |$)/);
	});
});
