import { afterEach, describe, expect, test, vi } from 'vitest';
import { changeAddress, createAddress, detectCountries, getAddressForm, getCountryOptions, loadSubdivisions, normalizeField, validateField } from './index';
import type { AddressValue, FormOptions } from './index';

const labels = (country: string) => {
	const form = getAddressForm(createAddress({ country }));
	return Object.fromEntries(Object.values(form.fields).map(field => [field!.name, field!.label]));
};

// Only US and Canadian region lists ship in the base bundle; load the rest.
const loadedForm = async (value: AddressValue, options?: FormOptions) => {
	await loadSubdivisions(value, options);
	return getAddressForm(value, options);
};

describe('country formats', () => {
	test('uses each country\'s own field names (#5, #6, #7)', () => {
		expect(labels('GB')).toMatchObject({ locality: 'Town/City', postal_code: 'Postcode' });
		expect(labels('JE')).toMatchObject({ locality: 'Parish', postal_code: 'Postcode' });
		expect(labels('CL')).toMatchObject({ administrative_area: 'Region', locality: 'Commune' });
		expect(labels('US')).toMatchObject({ administrative_area: 'State', postal_code: 'ZIP Code' });
	});

	test('lays out fields in the order the country writes them', () => {
		expect(getAddressForm(createAddress({ country: 'CL' })).rows).toEqual([
			['address1'], ['address2'], ['postal_code', 'locality'], ['administrative_area'],
		]);
	});

	test('switches to the local layout and names for the country\'s language', async () => {
		const form = await loadedForm(createAddress({ country: 'JP' }), { locale: 'ja-JP' });
		expect(form.rows[0]).toEqual(['postal_code']);
		expect(form.fields.administrative_area!.options!.find(option => '13' === option.value)!.label).toBe('東京都');

		const english = getAddressForm(createAddress({ country: 'JP' }));
		expect(english.fields.administrative_area!.options!.find(option => '13' === option.value)!.label).toBe('Tokyo');
	});

	test('keeps the data\'s order for numeric subdivision codes', async () => {
		const options = (await loadedForm(createAddress({ country: 'JP' }))).fields.administrative_area!.options!;
		expect(options.slice(1, 3)).toEqual([{ value: '01', label: 'Hokkaido' }, { value: '02', label: 'Aomori' }]);
	});

	test('lists Chilean regions north to south', async () => {
		const options = (await loadedForm(createAddress({ country: 'CL' }))).fields.administrative_area!.options!;
		expect(options.map(option => option.value).slice(1)).toEqual(
			['AP', 'TA', 'AN', 'AT', 'CO', 'VS', 'RM', 'LI', 'ML', 'NB', 'BI', 'AR', 'LR', 'LL', 'AI', 'MA']
		);
	});

	test('ships US and Canadian regions and loads other countries\' on demand', async () => {
		expect(getAddressForm(createAddress({ country: 'US' })).fields.administrative_area!.options).toHaveLength(63);
		expect(getAddressForm(createAddress({ country: 'CA' })).pending).toEqual([]);

		const mexico = createAddress({ country: 'MX' });
		expect(getAddressForm(mexico).pending).toEqual(['MX']);
		expect(getAddressForm(mexico).fields.administrative_area!.options).toBeUndefined();
		const loaded = await loadedForm(mexico);
		expect(loaded.pending).toEqual([]);
		expect(loaded.fields.administrative_area!.options!.find(option => 'JAL' === option.value)!.label).toBe('Jalisco');
	});

	test('loads comunas with Chile\'s regions, so choosing a region needs no second load', async () => {
		await loadedForm(createAddress({ country: 'CL' }));
		const form = getAddressForm(createAddress({ country: 'CL', administrative_area: 'RM' }));
		expect(form.pending).toEqual([]);
		expect(form.fields.locality!.options!.map(option => option.value)).toContain('Providencia');
	});

	test('fills country defaults and falls back for unknown countries', () => {
		expect(createAddress({ country: 'SG' }).locality).toBe('Singapore');
		expect(getAddressForm(createAddress({ country: 'XX' })).rows).toEqual([['address1'], ['address2'], ['locality']]);
	});
});

describe('changeAddress', () => {
	test('keeps the street address when the country changes', () => {
		const address = createAddress({ country: 'US', address1: '1 Main St', locality: 'Boulder', administrative_area: 'CO' });
		expect(changeAddress(address, 'country', 'CA')).toEqual(createAddress({ country: 'CA', address1: '1 Main St' }));
	});

	test('clears a comuna the new region doesn\'t have', async () => {
		const changed = changeAddress(createAddress({ country: 'CL', administrative_area: 'RM', locality: 'Providencia' }), 'administrative_area', 'VS');
		await loadSubdivisions(changed);
		expect(getAddressForm(changed).value.locality).toBe('');
	});

	test('keeps a city typed before its state when the state lists it (Brazil shows the city first)', async () => {
		const changed = changeAddress(createAddress({ country: 'BR', locality: 'são paulo' }), 'administrative_area', 'SP');
		await loadSubdivisions(changed);
		const form = getAddressForm(changed);
		expect(form.fields.locality?.options).toBeDefined();
		expect(form.value.locality).toBe('São Paulo');
	});

	test('turns a region name into its code and drops a value the list lacks', () => {
		expect(getAddressForm(createAddress({ country: 'US', administrative_area: 'california' })).value.administrative_area).toBe('CA');
		expect(getAddressForm(createAddress({ country: 'US', administrative_area: 'Calif' })).value.administrative_area).toBe('');
		expect(createAddress({ country: 'us' }).country).toBe('US');
	});
});

describe('postal codes', () => {
	test.each([
		['NL', '5482kl', '5482 KL'],
		['NL', ' 5482  kl ', '5482 KL'],
		['GB', 'ec1y8sy', 'EC1Y 8SY'],
		['CA', 'h3z2y7', 'H3Z 2Y7'],
		['FI', 'FI-00100', '00100'],
		['US', '95014', '95014'],
	])('%s: normalizes %j to %j', (country, input, expected) => {
		expect(normalizeField(country, 'postal_code', input)).toBe(expected);
		expect(validateField({ country }, 'postal_code', input)).toBe('');
	});

	test('rejects a code in the wrong format with an example', () => {
		expect(validateField({ country: 'NL' }, 'postal_code', '548 KL')).toBe('Enter a valid Postal Code, such as 1234 AB.');
		expect(validateField({ country: 'NL' }, 'postal_code', '')).toBe('');
		expect(validateField({ country: 'NL' }, 'locality', 'anything')).toBe('');
	});

	test('checks a postal code against its region where the region narrows it, as commerceguys does', () => {
		// Bogotá's codes start with 11, Antioquia's with 05.
		expect(validateField({ country: 'CO', administrative_area: 'DC' }, 'postal_code', '110111')).toBe('');
		expect(validateField({ country: 'CO', administrative_area: 'ANT' }, 'postal_code', '110111')).toMatch(/^Enter a valid/);
		expect(validateField({ country: 'CO', administrative_area: 'ANT' }, 'postal_code', '050001')).toBe('');
		expect(validateField({ country: 'CO' }, 'postal_code', '110111')).toBe('');
		// Taiwan's five-digit codes would fail China's six-digit pattern.
		expect(validateField({ country: 'CN', administrative_area: 'TW' }, 'postal_code', '10048')).toBe('');
	});

	test('accepts every country\'s own example codes, typed in lowercase (#1)', () => {
		const failures = getCountryOptions().map(option => option.value).flatMap(country => {
			const form = getAddressForm(createAddress({ country }));
			return (form.fields.postal_code?.examples || [])
				.filter(example => validateField({ country }, 'postal_code', example.toLowerCase()))
				.map(example => `${ country } ${ example }`);
		});
		expect(failures).toEqual([]);
	});
});

describe('getCountryOptions', () => {
	test('lists preferred countries first, then a separator, then all countries by name', () => {
		const options = getCountryOptions({ preferred: ['CA', 'XX', 'MX', 'CA'] });
		expect(options.slice(0, 3)).toEqual([
			{ value: 'CA', label: 'Canada' },
			{ value: 'MX', label: 'Mexico' },
			{ value: '', label: '--------------------', disabled: true },
		]);
		const rest = options.slice(3).map(option => option.label);
		expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
	});

	test('names countries in the given locale', () => {
		expect(getCountryOptions({ locale: 'de' }).find(option => 'DE' === option.value)!.label).toBe('Deutschland');
	});
});

describe('detectCountries', () => {
	afterEach(() => vi.restoreAllMocks());

	const detect = (timeZone: string, languages: string[]) => {
		vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
		vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
		return detectCountries();
	};

	test('uses the time zone\'s own country, not a merged neighbor', () => {
		expect(detect('Europe/Brussels', ['en'])[0]).toBe('BE');
		expect(detect('Asia/Singapore', ['en'])[0]).toBe('SG');
		expect(detect('Europe/Zurich', ['en'])[0]).toBe('CH');
	});

	test('knows the old zone names browsers still report', () => {
		expect(detect('Asia/Calcutta', ['en'])[0]).toBe('IN');
		expect(detect('Europe/Kiev', ['en'])[0]).toBe('UA');
	});

	test('adds regions from browser languages', () => {
		expect(detect('America/New_York', ['fr-CA', 'en-US', 'en'])).toEqual(['US', 'CA']);
	});
});
