import { expect, test } from './test.js';

// The docs demo renders the React component. These checks cover what a
// shopper sees and types in every engine: per-country fields and required
// markers, time zone autodetection, and blur normalization.

const countries = {
	US: ['Address *', 'Address Line 2', 'City *', 'State *', 'ZIP Code *'],
	GB: ['Address *', 'Address Line 2', 'Town/City *', 'County', 'Postcode *'],
	JE: ['Address *', 'Address Line 2', 'Parish *', 'Postcode *'],
	JP: ['Address *', 'Address Line 2', 'City', 'Prefecture *', 'Postal Code *'],
	BR: ['Address *', 'Address Line 2', 'Neighborhood', 'City *', 'State *', 'Postal Code *'],
	CL: ['Address *', 'Address Line 2', 'Postal Code', 'Commune *', 'Region *'],
	NL: ['Address *', 'Address Line 2', 'Postal Code *', 'City *'],
};

const form = page => page.locator('form');
// Each label's text, with ' *' added where Franklin marks the field required.
const labels = page => form(page).locator('label').evaluateAll(els =>
	els.map(el => el.textContent + (el.classList.contains('franklin__label--required') ? ' *' : '')));

test.describe('per-country fields', () => {
	test.use({ timezoneId: 'America/New_York' });

	for (const [country, expected] of Object.entries(countries)) {
		test(`${ country } shows its fields in order`, async ({ page }) => {
			await page.goto('/franklin/');
			await page.getByLabel('Country', { exact: true }).selectOption(country);
			expect(await labels(page)).toEqual(['Country *', ...expected]);
		});
	}
});

for (const [timezoneId, country] of [
	['America/New_York', 'US'],
	['Europe/London', 'GB'],
	['Asia/Tokyo', 'JP'],
]) {
	test.describe(`time zone ${ timezoneId }`, () => {
		test.use({ timezoneId });

		test(`defaults to ${ country }`, async ({ page }) => {
			await page.goto('/franklin/');
			await expect(page.getByLabel('Country', { exact: true })).toHaveValue(country);
		});
	});
}

test.describe('typing an address', () => {
	test.use({ timezoneId: 'America/New_York' });

	test('trims a field on blur and keeps the street when the country changes', async ({ page }) => {
		await page.goto('/franklin/');
		const city = page.getByLabel('City', { exact: true });
		await page.getByLabel('Address', { exact: true }).fill('1750 30th St');
		await city.fill('  Boulder ');
		await city.blur();
		await expect(city).toHaveValue('Boulder');

		await page.getByLabel('Country', { exact: true }).selectOption('GB');
		await expect(page.getByLabel('Address', { exact: true })).toHaveValue('1750 30th St');
		await expect(page.getByLabel('Town/City', { exact: true })).toHaveValue('');
	});

	test('the browser blocks submitting a form with a missing required field', async ({ page }) => {
		await page.goto('/franklin/');
		await page.getByLabel('Address', { exact: true }).fill('1750 30th St');
		await page.getByRole('button', { name: /Submit/ }).click();
		// Native validation keeps the page from navigating and flags the field.
		await expect(page).toHaveURL(/\/franklin\/$/);
		expect(await page.getByLabel('City', { exact: true }).evaluate(el => el.validity.valueMissing)).toBe(true);
	});
});
