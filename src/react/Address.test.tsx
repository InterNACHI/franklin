import React from 'react';
import { renderToString } from 'react-dom/server';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Address } from '../react';

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('Address', () => {
	test('renders the fields for the default country as named form inputs', () => {
		const { container } = render(<Address defaultCountry="US" autodetect={ false } />);

		const names = [...container.querySelectorAll('[name]')].map(el => el.getAttribute('name'));
		expect(names).toEqual([
			'address[country]',
			'address[address1]',
			'address[address2]',
			'address[locality]',
			'address[administrative_area]',
			'address[postal_code]',
		]);

		const zip = screen.getByLabelText('ZIP Code');
		expect(zip).toHaveProperty('required', true);
		expect(zip.getAttribute('autocomplete')).toBe('postal-code');
		expect(screen.getByLabelText('Address Line 2')).toHaveProperty('required', false);
		expect(screen.getByLabelText('State').tagName).toBe('SELECT');
	});

	test('detects the country after mounting, so server and browser render the same markup', async () => {
		vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Brussels' } as Intl.ResolvedDateTimeFormatOptions);

		expect(renderToString(<Address />)).toContain('value="US" selected=""');

		render(<Address />);
		await waitFor(() => expect(screen.getByLabelText('Country')).toHaveProperty('value', 'BE'));
		expect(screen.getByLabelText('Postal Code')).toBeTruthy();
	});

	test('keeps a given country instead of the detected one', () => {
		vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Brussels' } as Intl.ResolvedDateTimeFormatOptions);
		render(<Address defaultCountry="CA" />);
		expect(screen.getByLabelText('Country')).toHaveProperty('value', 'CA');
		expect(screen.getAllByRole('option', { name: 'Belgium' })).toHaveLength(2);
	});

	test('unmounts without an onChange prop', () => {
		const { unmount } = render(<Address defaultCountry="US" autodetect={ false } />);
		expect(() => unmount()).not.toThrow();
	});

	test('changing the country keeps the street address and clears the rest', () => {
		const onChange = vi.fn<(value: unknown) => void>();
		render(<Address defaultCountry="US" autodetect={ false } onChange={ onChange } />);

		fireEvent.change(screen.getByLabelText('Address'), { target: { value: '1750 30th St' } });
		fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Boulder' } });
		fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'GB' } });

		expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
			country: 'GB',
			address1: '1750 30th St',
			locality: '',
		}));
		expect(screen.getByLabelText('Town/City')).toHaveProperty('value', '');
		expect(screen.getByLabelText('Postcode')).toBeTruthy();
		expect(screen.queryByLabelText('State')).toBeNull();
	});

	test('normalizes a postal code when it loses focus', () => {
		const onChange = vi.fn<(value: unknown) => void>();
		render(<Address defaultCountry="NL" autodetect={ false } onChange={ onChange } />);

		const postcode = screen.getByLabelText('Postal Code') as HTMLInputElement;
		fireEvent.change(postcode, { target: { value: ' 5482kl ' } });
		fireEvent.blur(postcode);

		expect(postcode.value).toBe('5482 KL');
		expect(postcode.validity.customError).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ postal_code: '5482 KL' }));
	});

	test('flags a postal code that does not match the country format', () => {
		render(<Address defaultCountry="US" autodetect={ false } />);

		const zip = screen.getByLabelText('ZIP Code') as HTMLInputElement;
		fireEvent.change(zip, { target: { value: '1234' } });

		expect(zip.validationMessage).toMatch(/^Enter a valid ZIP Code, such as /);
	});

	test('loads Chilean regions, then comunas once a region is chosen', async () => {
		render(<Address defaultCountry="CL" autodetect={ false } />);

		// Chile's regions load on demand, like every country's but the US and Canada.
		await waitFor(() => expect(screen.getByLabelText('Region').tagName).toBe('SELECT'));
		const region = screen.getByLabelText('Region') as HTMLSelectElement;
		expect([...region.options].slice(1, 3).map(option => option.value)).toEqual(['AP', 'TA']);
		expect(screen.getByLabelText('Commune').tagName).toBe('INPUT');

		fireEvent.change(region, { target: { value: 'RM' } });

		await waitFor(() => expect(screen.getByLabelText('Commune').tagName).toBe('SELECT'));
		const communes = [...(screen.getByLabelText('Commune') as HTMLSelectElement).options].map(option => option.value);
		expect(communes).toContain('Providencia');
	});

	test('follows the value prop when controlled', () => {
		const { rerender } = render(<Address autodetect={ false } value={ { country: 'CA', locality: 'Ottawa' } } />);
		expect(screen.getByLabelText('City')).toHaveProperty('value', 'Ottawa');

		rerender(<Address autodetect={ false } value={ { country: 'CA', locality: 'Toronto' } } />);
		expect(screen.getByLabelText('City')).toHaveProperty('value', 'Toronto');
	});

	test('prefixes autocomplete tokens with the section', () => {
		render(<Address defaultCountry="US" autodetect={ false } section="billing" />);
		expect(screen.getByLabelText('ZIP Code').getAttribute('autocomplete')).toBe('billing postal-code');
		expect(screen.getByLabelText('Country').getAttribute('autocomplete')).toBe('billing country');
	});

	test('adds custom class names to Franklin\'s own, and marks required labels', () => {
		const { container } = render(
			<Address defaultCountry="US" autodetect={ false } classNames={ { input: 'my-input' } } />
		);

		expect(screen.getByLabelText('City').className).toBe('franklin__input my-input');
		expect(screen.getByLabelText('Country').className).toBe('franklin__select');
		expect(container.querySelector('label[for="franklin-address-locality"]')!.className).toBe('franklin__label franklin__label--required');
		expect(container.querySelector('label[for="franklin-address-address2"]')!.className).toBe('franklin__label');
	});

	test('restores the address after Back, but not on a fresh visit', () => {
		const { unmount } = render(<Address autodetect={ false } defaultCountry="US" />);
		fireEvent.change(screen.getByLabelText('Address'), { target: { value: '1 Main St' } });
		window.dispatchEvent(new Event('pagehide'));
		unmount();

		vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'navigate' } as unknown as PerformanceEntry]);
		const fresh = render(<Address autodetect={ false } defaultCountry="US" />);
		expect(screen.getByLabelText('Address')).toHaveProperty('value', '');
		fresh.unmount();

		vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'back_forward' } as unknown as PerformanceEntry]);
		render(<Address autodetect={ false } defaultCountry="US" />);
		expect(screen.getByLabelText('Address')).toHaveProperty('value', '1 Main St');
		sessionStorage.clear();
	});
});
