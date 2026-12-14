import { afterEach, describe, expect, test } from 'vitest';
import { createAddress, loadSubdivisions } from './address';
import { renderAddressHTML, validateAddress } from './server';
import { defineFranklinAddress } from '../element/FranklinAddress';

afterEach(() => document.body.replaceChildren());

describe('renderAddressHTML', () => {
	test('renders the country\'s fields with Franklin\'s names, selected values, and escaped text', () => {
		document.body.innerHTML = `<form>${ renderAddressHTML({ country: 'US', address1: '1 "Main" <St>', administrative_area: 'CA' }, { name: 'shipping', section: 'shipping', refreshButton: true }) }</form>`;
		const data = Object.fromEntries(new FormData(document.querySelector('form')!));
		expect(data).toMatchObject({ 'shipping[country]': 'US', 'shipping[address1]': '1 "Main" <St>', 'shipping[administrative_area]': 'CA' });
		expect(document.querySelector('label[for="franklin-shipping-administrative_area"]')!.textContent).toBe('State *');
		expect((document.querySelector('[name="shipping[postal_code]"]') as HTMLInputElement).autocomplete).toBe('shipping postal-code');
		expect(document.querySelector('[data-franklin-fallback]')!.getAttribute('name')).toBe('shipping[_refresh]');
	});

	test('matches the element, which upgrades it in place', () => {
		document.body.innerHTML = `<form><franklin-address name="shipping" autodetect="off">${ renderAddressHTML({ country: 'GB', locality: 'London' }, { name: 'shipping', refreshButton: true }) }</franklin-address></form>`;
		const locality = document.querySelector('[name="shipping[locality]"]');
		defineFranklinAddress();
		expect(document.querySelector('franklin-address')!.hasAttribute('enhanced')).toBe(true);
		expect(document.querySelector('[name="shipping[locality]"]')).toBe(locality);
		expect(document.querySelector('[data-franklin-fallback]')).toBeNull();
	});
});

describe('validateAddress', () => {
	test('accepts a fallback submission: names become codes, postcodes normalize, unused fields drop', () => {
		const result = validateAddress({ country: 'us', address1: ' 1 Main St ', locality: 'Cupertino', administrative_area: 'california', postal_code: '95014', sorting_code: 'X', _refresh: '1' });
		expect(result.errors).toEqual({});
		expect(result.valid).toBe(true);
		expect(result.address).toEqual({ country: 'US', address1: '1 Main St', address2: '', locality: 'Cupertino', administrative_area: 'CA', sublocality: '', postal_code: '95014', sorting_code: '' });
	});

	test('reports each problem by field', () => {
		const result = validateAddress({ country: 'NL', address1: 'Kerkstraat 1', postal_code: '54' });
		expect(result.valid).toBe(false);
		expect(result.errors).toEqual({ locality: 'City is required.', postal_code: 'Enter a valid Postal Code, such as 1234 AB.' });
	});

	test('rejects an unknown country and a region outside the list', () => {
		expect(validateAddress({ country: 'ZZ', address1: 'x', locality: 'y' }).errors.country).toBe('Choose a country from the list.');
		expect(validateAddress({ country: 'US', address1: 'x', locality: 'y', administrative_area: 'Ontario', postal_code: '95014' }).errors).toEqual({ administrative_area: 'Choose a State from the list.' });
	});

	test('keeps the city when a region name converts to a code', async () => {
		const input = { country: 'CL', address1: 'Av. Providencia 1', administrative_area: 'Metropolitana de Santiago', locality: 'Providencia' };
		await loadSubdivisions(createAddress(input));
		const result = validateAddress(input);
		expect(result.address).toMatchObject({ administrative_area: 'RM', locality: 'Providencia' });
	});
});
