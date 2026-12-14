import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as core from '../core';

const fault = vi.hoisted(() => ({ form: (_country: string): boolean => false, normalize: false }));
vi.mock('../core', async original => {
	const real = await original<typeof core>();
	return {
		...real,
		getAddressForm: (value: core.AddressValue, options?: core.FormOptions) => {
			if (fault.form(value.country)) {
				throw new Error('boom');
			}
			return real.getAddressForm(value, options);
		},
		normalizeField: (country: string, field: core.Field, value: string) => {
			if (fault.normalize) {
				throw new Error('boom');
			}
			return real.normalizeField(country, field, value);
		},
	};
});

// Region lists outside the US and Canada download on demand.
const lists = vi.hoisted(() => ({ fail: '' }));
vi.mock('../core/subdivision-loader', async original => {
	const real = (await original<{ default: (key: string) => Promise<string | undefined> }>()).default;
	return { default: (key: string) => lists.fail && key.startsWith(lists.fail) ? Promise.reject(new Error('offline')) : real(key) };
});

const { Address } = await import('../index');

const submitted = (container: HTMLElement) => Object.fromEntries(
	[...container.querySelectorAll<HTMLInputElement>('[name]')].map(control => [control.name, control.value])
);

let reportError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	reportError = vi.spyOn(globalThis, 'reportError').mockImplementation(() => {});
	// React logs errors its boundaries catch
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	fault.form = () => false;
	fault.normalize = false;
	lists.fail = '';
});

describe('Address error boundary', () => {
	test('a failed first render shows plain fields holding the starting address, and reports it', () => {
		fault.form = country => 'CL' === country;
		const onError = vi.fn<(error: unknown) => void>();
		const { container } = render(
			<Address name="shipping" autodetect={ false } defaultValue={ { country: 'CL', address1: 'Av. Pedro Aguirre Cerda 1570', locality: 'Providencia' } } onError={ onError } />
		);

		expect(container.querySelector('.franklin__grid--plain')).not.toBeNull();
		expect(submitted(container)).toEqual({
			'shipping[country]': 'CL',
			'shipping[address1]': 'Av. Pedro Aguirre Cerda 1570',
			'shipping[address2]': '',
			'shipping[locality]': 'Providencia',
			'shipping[administrative_area]': '',
			'shipping[postal_code]': '',
		});
		expect(screen.getByLabelText('Address line 1 *')).toHaveProperty('required', true);
		expect(onError).toHaveBeenCalledOnce();
		expect(reportError).toHaveBeenCalledOnce();
	});

	test('a failure after a country change keeps what the customer entered', () => {
		const { container } = render(<Address autodetect={ false } defaultCountry="US" />);
		fireEvent.change(screen.getByLabelText('Address *'), { target: { value: '1 Main St' } });

		fault.form = country => 'CA' === country;
		fireEvent.change(screen.getByLabelText('Country *'), { target: { value: 'CA' } });

		expect(submitted(container)).toMatchObject({ 'address[country]': 'CA', 'address[address1]': '1 Main St' });
		expect(reportError).toHaveBeenCalledOnce();
	});

	test('a failing event handler also falls back instead of throwing', () => {
		const { container } = render(<Address autodetect={ false } defaultCountry="NL" />);
		const postcode = screen.getByLabelText('Postal Code *');
		fireEvent.change(postcode, { target: { value: '5482kl' } });

		fault.normalize = true;
		expect(() => fireEvent.blur(postcode)).not.toThrow();

		expect(container.querySelector('.franklin__grid--plain')).not.toBeNull();
		expect(submitted(container)).toMatchObject({ 'address[country]': 'NL', 'address[postal_code]': '5482kl' });
		expect(reportError).toHaveBeenCalledOnce();
	});
});

describe('Address region lists', () => {
	test('a failed download leaves the region a required text input that submits', async () => {
		lists.fail = 'MX';
		const { container } = render(<Address name="shipping" autodetect={ false } defaultCountry="MX" />);
		await new Promise(resolve => setTimeout(resolve, 0));

		const region = screen.getByLabelText('State *') as HTMLInputElement;
		expect(region.tagName).toBe('INPUT');
		expect(region.required).toBe(true);
		fireEvent.change(region, { target: { value: 'Jalisco' } });
		expect(submitted(container)).toMatchObject({ 'shipping[country]': 'MX', 'shipping[administrative_area]': 'Jalisco' });
		expect(reportError).not.toHaveBeenCalled();
	});
});
