import data from '../data/countries.json';
import subdivisionLoader from './subdivision-loader';
import type { CountryData, SubdivisionEntry } from './types';

const countries = data.countries as unknown as Record<string, CountryData>;
const timezones = data.tz as Record<string, string>;

// The address format commerceguys/addressing uses for countries it has no
// definition for.
const GENERIC: CountryData = {
	name: '',
	layout: [['address1'], ['address2'], ['locality']],
	required: ['address1', 'locality'],
};

type Loader = (key: string) => Promise<SubdivisionEntry[] | undefined>;

const loader: Loader | null = subdivisionLoader;
const loaded = new Map<string, SubdivisionEntry[] | null>();

export function countryCodes(): string[] {
	return Object.keys(countries);
}

export function hasCountry(code: string): boolean {
	return code in countries;
}

/** Returns the country's data, or a generic format for an unknown code. */
export function getCountry(code: string): CountryData {
	return countries[code] || { ...GENERIC, name: code };
}

export function countryForTimezone(timezone: string): string | undefined {
	return timezones[timezone];
}

/** The key for the list under `parents`, such as `CL|RM`. */
export function subdivisionKey(parents: string[]): string {
	return parents.join('|');
}

/**
 * Returns the list under `parents`: an array, `null` when there is none, or
 * `undefined` when it has not loaded yet.
 */
export function getSubdivisionList(parents: string[]): SubdivisionEntry[] | null | undefined {
	if (1 === parents.length) {
		return getCountry(parents[0]).subdivisions || null;
	}
	if (!loader) {
		return null;
	}
	return loaded.get(subdivisionKey(parents));
}

export async function loadSubdivisionLists(keys: string[]): Promise<void> {
	await Promise.all(keys.map(async key => {
		if (!loader || loaded.has(key)) {
			return;
		}
		try {
			loaded.set(key, (await loader(key)) || null);
		} catch {
			loaded.set(key, null);
		}
	}));
}
