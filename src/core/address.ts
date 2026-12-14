import { countryCodes, getCountry, getSubdivisionList, hasCountry, loadSubdivisionLists, subdivisionKey } from './data';
import { getLabel } from './labels';
import type { AddressForm, AddressValue, CountryData, Field, FieldConfig, FormOptions, Option, SubdivisionEntry } from './types';

export const FIELDS: Field[] = [
	'address1',
	'address2',
	'administrative_area',
	'locality',
	'sublocality',
	'postal_code',
	'sorting_code',
];

const AUTOCOMPLETE: Record<Field, string> = {
	address1: 'address-line1',
	address2: 'address-line2',
	administrative_area: 'address-level1',
	locality: 'address-level2',
	sublocality: 'address-level3',
	postal_code: 'postal-code',
	sorting_code: 'off',
};

/** Builds a complete address from a partial one, filling in country defaults. */
export function createAddress(value: Partial<AddressValue> = {}, defaultCountry = 'US'): AddressValue {
	const country = value.country?.trim().toUpperCase() || defaultCountry;
	const address = { country } as AddressValue;
	for (const field of FIELDS) {
		address[field] = value[field] ?? getCountry(country).defaults?.[field] ?? '';
	}
	return address;
}

/**
 * Returns the address with one field changed. Changing the country keeps the
 * street address and clears the rest. Fields below a changed subdivision keep
 * their values; `getAddressForm()` clears them only when its new list has no
 * matching choice, so a city typed before its state survives.
 */
export function changeAddress(value: AddressValue, field: Field | 'country', next: string): AddressValue {
	if ('country' === field) {
		if (next === value.country) {
			return value;
		}
		return createAddress({ country: next, address1: value.address1, address2: value.address2 });
	}

	return next === value[field] ? value : { ...value, [field]: next };
}

/**
 * Describes the form for an address: its rows, labels, rules, and choices,
 * and the address to show in it. Where a field has a list, that address holds
 * the list's code: a name such as "California" becomes `CA`, and a value the
 * list doesn't have becomes empty.
 */
export function getAddressForm(input: AddressValue, options: FormOptions = {}): AddressForm {
	const country = getCountry(input.country);
	const local = usesLocalNames(country, options.locale);
	const rows = (local && country.localLayout) || country.layout;
	const used = rows.flat();
	const pending: string[] = [];
	const fields: AddressForm['fields'] = {};

	// Parents before children, whatever order the layout shows them in, since
	// each list depends on the choice above it.
	const value = { ...input };
	const lists: Partial<Record<Field, Option[]>> = {};
	for (const field of country.subdivisionFields || []) {
		const list = used.includes(field) ? subdivisionOptions(value, country, field, local, pending) : undefined;
		if (list) {
			lists[field] = list;
			value[field] = matchChoice(list, value[field]);
		}
	}

	for (const field of used) {
		const config: FieldConfig = {
			name: field,
			label: getLabel(country, field, options.labels),
			required: country.required.includes(field),
			autocomplete: autocomplete(field, options.section),
		};

		if (lists[field]) {
			config.options = lists[field];
		}

		if ('postal_code' === field && country.postalCode?.examples) {
			config.examples = country.postalCode.examples;
		}

		fields[field] = config;
	}

	return { country: value.country, value, rows, fields, pending };
}

/** Loads the subdivision lists the address's form needs. */
export async function loadSubdivisions(value: AddressValue, options: FormOptions = {}): Promise<void> {
	await loadSubdivisionLists(getAddressForm(value, options).pending);
}

/**
 * Options for a country select, by name. Preferred countries come first,
 * marked `preferred`, and appear again in the full list.
 */
export function getCountryOptions(options: { locale?: string; preferred?: string[] } = {}): Option[] {
	const names = displayNames(options.locale);
	const label = (code: string) => names?.of(code) || getCountry(code).name;

	const all = countryCodes()
		.map(code => ({ value: code, label: label(code) }))
		.sort((a, b) => a.label.localeCompare(b.label, options.locale));

	const preferred = [...new Set(options.preferred || [])].filter(hasCountry);
	if (!preferred.length) {
		return all;
	}

	return [
		...preferred.map(code => ({ value: code, label: label(code), preferred: true })),
		...all,
	];
}

function subdivisionOptions(value: AddressValue, country: CountryData, field: Field, local: boolean, pending: string[]): Option[] | undefined {
	const fields = country.subdivisionFields || [];
	const depth = fields.indexOf(field);
	if (-1 === depth) {
		return undefined;
	}

	// Walk down from the country through the selected subdivisions
	const parents = [value.country];
	for (const parentField of fields.slice(0, depth)) {
		const parent = getSubdivisionList(parents)?.find(([code]) => code === value[parentField]);
		if (!parent?.[3]) {
			return undefined;
		}
		parents.push(parent[0]);
	}

	const list = getSubdivisionList(parents);
	if (undefined === list) {
		pending.push(subdivisionKey(parents));
	}
	if (!list) {
		return undefined;
	}

	return [
		{ value: '', label: '--' },
		...list.map(entry => ({ value: entry[0], label: subdivisionLabel(entry, local) })),
	];
}

// The choice's code for a code or name in any case, or '' when no choice fits.
function matchChoice(choices: Option[], value: string): string {
	const wanted = value.trim().toLowerCase();
	if (!wanted) {
		return '';
	}
	return choices.find(choice => choice.value && (choice.value.toLowerCase() === wanted || choice.label.toLowerCase() === wanted))?.value ?? '';
}

function subdivisionLabel([code, name, localName]: SubdivisionEntry, local: boolean): string {
	return (local && localName) || name || code;
}

function usesLocalNames(country: CountryData, locale?: string): boolean {
	if (!locale || !country.locale) {
		return false;
	}
	return language(locale) === language(country.locale);
}

function language(locale: string): string {
	return locale.split(/[-_]/)[0].toLowerCase();
}

function autocomplete(field: Field, section?: string): string {
	const token = AUTOCOMPLETE[field];
	return section && 'off' !== token ? `${ section } ${ token }` : token;
}

function displayNames(locale?: string): Intl.DisplayNames | null {
	if (!locale || 'undefined' === typeof Intl.DisplayNames) {
		return null;
	}
	try {
		return new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' });
	} catch {
		return null;
	}
}
