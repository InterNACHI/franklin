import { countries as countryText, timezones as timezoneText } from '../data/countries';
import subdivisionLoader from './subdivision-loader';
import type { CountryData, Field, SubdivisionEntry } from './types';

// The data is compact text written by scripts/build-data/encode.mjs, which
// documents the format. A country is decoded the first time it is used.

const FIELDS: Record<string, Field> = {
	1: 'address1',
	2: 'address2',
	S: 'administrative_area',
	C: 'locality',
	D: 'sublocality',
	Z: 'postal_code',
	X: 'sorting_code',
};

const lines = new Map(countryText.split('\n').map(line => [line.slice(0, 2), line]));
const decoded = new Map<string, CountryData>();
let timezones: Map<string, string> | undefined;

// The address format commerceguys/addressing uses for countries it has no
// definition for.
const GENERIC: CountryData = {
	name: '',
	layout: [['address1'], ['address2'], ['locality']],
	required: ['address1', 'locality'],
};

type Loader = (key: string) => Promise<string | undefined>;

const loader: Loader | null = subdivisionLoader;
const loaded = new Map<string, SubdivisionEntry[] | null>();

export function countryCodes(): string[] {
	return [...lines.keys()];
}

export function hasCountry(code: string): boolean {
	return lines.has(code);
}

/** Returns the country's data, or a generic format for an unknown code. */
export function getCountry(code: string): CountryData {
	const line = lines.get(code);
	if (!line) {
		return { ...GENERIC, name: code };
	}
	let country = decoded.get(code);
	if (!country) {
		country = decodeCountry(line);
		decoded.set(code, country);
	}
	return country;
}

export function countryForTimezone(timezone: string): string | undefined {
	if (!timezones) {
		timezones = new Map();
		for (const group of timezoneText.split(';')) {
			const cut = group.lastIndexOf('/');
			for (const zone of group.slice(cut + 1).split(',')) {
				const [city, country] = zone.split(' ');
				timezones.set(`${ group.slice(0, cut) }/${ city }`, country);
			}
		}
	}
	return timezones.get(timezone);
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
	// Only the US and Canada carry their region list; other countries with
	// subdivision fields load theirs.
	const country = getCountry(parents[0]);
	if (1 === parents.length && (country.subdivisions || !country.subdivisionFields)) {
		return country.subdivisions || null;
	}
	if (!loader) {
		return null;
	}
	return loaded.get(subdivisionKey(parents));
}

// A chunk holds several lists, such as all of Chile's, so loading one key
// fills in its neighbors too.
export async function loadSubdivisionLists(keys: string[]): Promise<void> {
	await Promise.all(keys.map(async key => {
		if (!loader || loaded.has(key)) {
			return;
		}
		try {
			for (const line of (await loader(key) || '').split('\n')) {
				const cut = line.indexOf(';');
				if (-1 !== cut && !loaded.has(line.slice(0, cut))) {
					loaded.set(line.slice(0, cut), decodeSubdivisions(line.slice(cut + 1)));
				}
			}
		} catch {
			// Leave the field as free text.
		}
		if (!loaded.has(key)) {
			loaded.set(key, null);
		}
	}));
}

function decodeCountry(line: string): CountryData {
	const [, name, layout, required, types, pattern, prefix, examples, subdivisionFields, subdivisions, locale, localLayout, defaults, regional] = line.split(';');
	const country: CountryData = { name, layout: rows(layout), required: fields(required) };
	if (types) {
		country.types = pairs(types);
	}
	if (pattern) {
		country.postalCode = { pattern };
		if (prefix) {
			country.postalCode.prefix = prefix;
		}
		if (examples) {
			country.postalCode.examples = examples.split(',');
		}
		if (regional) {
			country.postalCode.subdivisions = Object.fromEntries(regional.split('~').map(entry => entry.split('=')));
		}
	}
	if (subdivisionFields) {
		country.subdivisionFields = fields(subdivisionFields);
	}
	if (subdivisions) {
		country.subdivisions = decodeSubdivisions(subdivisions);
	}
	if (locale) {
		country.locale = locale;
	}
	if (localLayout) {
		country.localLayout = rows(localLayout);
	}
	if (defaults) {
		country.defaults = pairs(defaults);
	}
	return country;
}

function decodeSubdivisions(text: string): SubdivisionEntry[] {
	return text.split('~').map(entry => {
		const [code, name, localName, hasChildren] = entry.split('=');
		const decodedEntry: SubdivisionEntry = [code];
		if (name || localName || hasChildren) {
			decodedEntry.push(name || null);
		}
		if (localName || hasChildren) {
			decodedEntry.push(localName || null);
		}
		if (hasChildren) {
			decodedEntry.push(1);
		}
		return decodedEntry;
	});
}

function fields(letters: string): Field[] {
	return [...letters].map(letter => FIELDS[letter]);
}

function rows(text: string): Field[][] {
	return text.split(',').map(fields);
}

function pairs(text: string): Partial<Record<Field, string>> {
	return Object.fromEntries(text.split(',').map(pair => [FIELDS[pair[0]], pair.slice(1)]));
}
