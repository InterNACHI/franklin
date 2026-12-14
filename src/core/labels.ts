import type { CountryData, Field } from './types';

/**
 * English labels, keyed by field type. Countries name the same field
 * differently: `administrative_area` is a `state` in the US and a
 * `prefecture` in Japan. Pass `labels` with any of these keys to translate
 * or reword them.
 */
export const defaultLabels: Record<string, string> = {
	country: 'Country',
	address1: 'Address',
	address2: 'Address Line 2',
	sorting_code: 'Sorting Code',

	// Administrative areas
	area: 'Area',
	canton: 'Canton',
	county: 'County',
	department: 'Department',
	district: 'District',
	do_si: 'Do/Si',
	emirate: 'Emirate',
	island: 'Island',
	parish: 'Parish',
	prefecture: 'Prefecture',
	province: 'Province',
	region: 'Region',
	state: 'State',

	// Localities
	city: 'City',
	commune: 'Commune',
	post_town: 'Post Town',
	suburb: 'Suburb',
	town_city: 'Town/City',

	// Dependent localities
	neighborhood: 'Neighborhood',
	townland: 'Townland',
	village_township: 'Village/Township',

	// Postal codes
	eircode: 'Eircode',
	pin: 'PIN Code',
	postal: 'Postal Code',
	postcode: 'Postcode',
	zip: 'ZIP Code',
};

const DEFAULT_TYPES: Partial<Record<Field, string>> = {
	administrative_area: 'province',
	locality: 'city',
	sublocality: 'suburb',
	postal_code: 'postal',
};

export function fieldType(country: CountryData, field: Field | 'country'): string {
	if ('country' === field) {
		return field;
	}
	return country.types?.[field] || DEFAULT_TYPES[field] || field;
}

export function getLabel(country: CountryData, field: Field | 'country', labels: Record<string, string> = {}): string {
	const type = fieldType(country, field);
	return labels[type] ?? defaultLabels[type] ?? type;
}
