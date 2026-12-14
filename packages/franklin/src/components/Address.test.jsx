import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Address } from '../index.mjs';

afterEach(cleanup);

// The default `onChange` returns its argument, which React then calls as an
// effect cleanup on unmount and throws. Pass a no-op until that is fixed.
const noop = () => {};

describe('Address', () => {
	test('renders the fields for the default country as named form inputs', () => {
		const { container } = render(<Address defaultCountry="US" autodetect={ false } onChange={ noop } />);

		const names = [...container.querySelectorAll('[name]')].map(el => el.getAttribute('name'));
		expect(names).toEqual([
			'address[country]',
			'address[address1]',
			'address[address2]',
			'address[locality]',
			'address[administrative_area]',
			'address[postal_code]',
		]);

		const zip = screen.getByLabelText('Zip *');
		expect(zip).toHaveProperty('required', true);
		expect(zip.getAttribute('autocomplete')).toBe('postal-code');
		expect(screen.getByLabelText('Address Line 2')).toHaveProperty('required', false);
		expect(screen.getByLabelText('State *').tagName).toBe('SELECT');
	});

	test('changing the country keeps the street address and clears the rest', () => {
		const onChange = vi.fn();
		render(<Address defaultCountry="US" autodetect={ false } onChange={ onChange } />);

		fireEvent.change(screen.getByLabelText('Address *'), { target: { value: '1750 30th St' } });
		fireEvent.change(screen.getByLabelText('City *'), { target: { value: 'Boulder' } });
		fireEvent.change(screen.getByLabelText('Country *'), { target: { value: 'GB' } });

		expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
			country: 'GB',
			address1: '1750 30th St',
			locality: '',
		}));
		expect(screen.getByLabelText('Post Town *')).toHaveProperty('value', '');
		expect(screen.queryByLabelText('State *')).toBeNull();
	});

	test('trims whitespace from a field when it loses focus', () => {
		const onChange = vi.fn();
		render(<Address defaultCountry="US" autodetect={ false } onChange={ onChange } />);

		const city = screen.getByLabelText('City *');
		fireEvent.change(city, { target: { value: '  Boulder ' } });
		fireEvent.blur(city);

		expect(city).toHaveProperty('value', 'Boulder');
		expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ locality: 'Boulder' }));
	});

	test('submits a single JSON value when asJSON is set', () => {
		const { container } = render(
			<Address name="shipping" asJSON defaultCountry="CA" autodetect={ false } value={ { locality: 'Ottawa' } } onChange={ noop } />
		);

		const named = container.querySelectorAll('[name]');
		expect(named).toHaveLength(1);
		expect(named[0].getAttribute('name')).toBe('shipping');
		expect(JSON.parse(named[0].getAttribute('value'))).toMatchObject({ country: 'CA', locality: 'Ottawa' });
	});

	test('applies custom class names and keeps defaults for the rest', () => {
		const { container } = render(
			<Address defaultCountry="US" autodetect={ false } classNames={ { input: 'my-input' } } onChange={ noop } />
		);

		expect(screen.getByLabelText('City *').className).toBe('my-input');
		expect(screen.getByLabelText('Country *').className).toBe('franklin__select');
		expect(container.querySelector('.franklin__grid')).not.toBeNull();
	});
});
