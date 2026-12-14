import { describe, expect, test } from 'vitest';
import Country from './Country.mjs';

describe('Country.find', () => {
	test('expands the US layout, labels, required fields, and patterns', () => {
		const us = Country.find('US');

		expect(us.name).toBe('United States');
		expect(us.grid).toEqual([
			['address1'],
			['address2'],
			['locality', 'administrative_area', 'postal_code'],
		]);
		expect(us.getLabel('administrative_area')).toBe('State');
		expect(us.getLabel('postal_code')).toBe('Zip');
		expect(us.isRequired('country')).toBe(true);
		expect(us.isRequired('postal_code')).toBe(true);
		expect(us.isRequired('address2')).toBe(false);
		expect(us.getDescription('postal_code')).toBe('e.g. 95014 or 22162-1010');
		expect(new RegExp(`^${ us.getPattern('postal_code') }$`).test('22162-1010')).toBe(true);
	});

	test('sorts administrative areas by Latin name and keeps local names', () => {
		const jp = Country.find('JP');
		const [first] = jp.administrative_areas;

		expect(first).toEqual({ code: '愛知県', name: '愛知県', latin_name: 'Aichi' });
		expect(jp.administrative_areas.map(area => area.latin_name))
			.toEqual(jp.administrative_areas.map(area => area.latin_name).sort((a, b) => a.localeCompare(b)));
	});

	test('falls back to the label when a field has no example', () => {
		expect(Country.find('GB').getDescription('locality')).toBe('Post Town');
	});
});

describe('Country.forSelection', () => {
	test('lists preferred countries first, then a disabled separator, then all countries by name', () => {
		const options = Country.forSelection(['CA', 'XX', 'MX']);

		expect(options.slice(0, 3)).toEqual([
			{ label: 'Canada', value: 'CA', key: 'CA-preferred' },
			{ label: 'Mexico', value: 'MX', key: 'MX-preferred' },
			{ label: '--------------------', value: '', disabled: true },
		]);

		const rest = options.slice(3).map(option => option.label);
		expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
		expect(rest).toContain('Canada');
	});
});
