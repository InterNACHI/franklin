#!/usr/bin/env node

// Builds Franklin's country data from commerceguys/addressing, the library
// galahad/laravel-addressing uses on the server, so both sides agree on
// fields, required rules, and subdivision codes. Franklin's own corrections
// live in overrides.mjs. Postal code examples come from Google's address data
// service and time zones from the IANA time zone database.

import { readdir, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchTarball, fetchText, mapLimit } from './fetch.mjs';
import { encodeChildren, encodeCountry, encodeTimezones, textModule } from './encode.mjs';
import { extractReturnedArray } from './php-array.mjs';
import overrides from './overrides.mjs';

const COMMERCEGUYS_VERSION = 'v2.4.0';

// Countries whose region lists ship in the base bundle. Every other country's
// list loads when someone picks that country, so the base bundle stays small
// for the US and Canada, where most addresses come from.
const EAGER = ['US', 'CA'];

const OUTPUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'data');

const FIELDS = {
	addressLine1: 'address1',
	addressLine2: 'address2',
	administrativeArea: 'administrative_area',
	locality: 'locality',
	dependentLocality: 'sublocality',
	postalCode: 'postal_code',
	sortingCode: 'sorting_code',
};

const TYPE_KEYS = {
	administrative_area_type: 'administrative_area',
	locality_type: 'locality',
	dependent_locality_type: 'sublocality',
	postal_code_type: 'postal_code',
};

const DEFAULT_TYPES = {
	administrative_area: 'province',
	locality: 'city',
	sublocality: 'suburb',
	postal_code: 'postal',
};

try {
	await run();
} catch (e) {
	console.error(e);
	process.exit(1);
}

async function run() {
	console.log(`Building country data from commerceguys/addressing ${ COMMERCEGUYS_VERSION }...`);

	const source = await fetchTarball('commerceguys/addressing', COMMERCEGUYS_VERSION);
	const php = await readFile(resolve(source, 'src/AddressFormat/AddressFormatRepository.php'), 'utf8');
	const generic = extractReturnedArray(php, 'getGenericDefinition');
	const definitions = extractReturnedArray(php, 'getDefinitions');
	const names = JSON.parse(await readFile(resolve(source, 'resources/country/en.json'), 'utf8'));
	const subdivisionFiles = await readSubdivisionFiles(resolve(source, 'resources/subdivision'));

	await rm(OUTPUT_DIR, { recursive: true, force: true });
	await mkdir(resolve(OUTPUT_DIR, 'subdivisions'), { recursive: true });

	const codes = Object.keys(names);
	const examples = await getPostalCodeExamples(
		Object.fromEntries(codes.filter(code => definitions[code]?.postal_code_pattern).map(code => [code, definitions[code]]))
	);

	const countries = {};
	const topLevel = {};
	const children = {};

	for (const code of codes) {
		const definition = { ...generic, ...definitions[code] };
		const override = overrides[code] || {};
		const country = buildCountry(code, names[code], definition, override, examples[code]);

		const groups = subdivisionFiles.get(code);
		// Some regions narrow the country's pattern, such as each Colombian
		// department's first two digits. commerceguys checks the region's
		// pattern instead of the country's, so Franklin does too.
		const top = groups?.get(code);
		const regional = top ? Object.entries(top.subdivisions).filter(([, s]) => s.postal_code_pattern) : [];
		if (regional.length && country.postalCode) {
			country.postalCode.subdivisions = Object.fromEntries(regional.map(([id, s]) => [id, s.postal_code_pattern]));
		}

		if (groups && country.subdivisionFields) {
			const list = collectSubdivisions([code], groups, country.subdivisionFields, override, children);
			if (EAGER.includes(code)) {
				country.subdivisions = list;
			} else if (list) {
				topLevel[code] = list;
			}
		}

		countries[code] = country;
	}

	const base = textModule({
		countries: Object.keys(countries).sort().map(code => encodeCountry(code, countries[code])).join('\n'),
		timezones: encodeTimezones(await getTimezones()),
	});
	await writeFile(resolve(OUTPUT_DIR, 'countries.ts'), base);
	await writeChildren(topLevel, children);

	for (const code of Object.keys(overrides)) {
		if (!countries[code]) {
			throw new Error(`overrides.mjs has an entry for unknown country ${ code }.`);
		}
	}

	console.log(`${ codes.length } countries, ${ Object.keys(topLevel).length + Object.keys(children).length } lazy subdivision lists.`);
	console.log(`Base data: ${ kb(Buffer.byteLength(base)) } (${ kb(gzipSync(base).length) } gzipped).`);
}

function buildCountry(code, name, definition, override, examples) {
	const country = { name };

	country.layout = parseFormat(definition.format);
	if (definition.local_format) {
		country.localLayout = parseFormat(definition.local_format);
	}
	if (definition.locale) {
		country.locale = definition.locale;
	}

	country.required = (definition.required_fields || [])
		.map(field => FIELDS[field])
		.filter(Boolean);

	const types = {};
	for (const [key, field] of Object.entries(TYPE_KEYS)) {
		const type = override.types?.[field] || definition[key];
		if (type && type !== DEFAULT_TYPES[field]) {
			types[field] = type;
		}
	}
	if (Object.keys(types).length) {
		country.types = types;
	}

	if (definition.postal_code_pattern) {
		country.postalCode = { pattern: definition.postal_code_pattern };
		if (definition.postal_code_prefix) {
			country.postalCode.prefix = definition.postal_code_prefix;
		}
		if (examples?.length) {
			country.postalCode.examples = examples;
		}
	}

	if (definition.default_values) {
		country.defaults = Object.fromEntries(
			Object.entries(definition.default_values).map(([field, value]) => [FIELDS[field], value])
		);
	}

	if (definition.subdivision_data_fields?.length) {
		country.subdivisionFields = definition.subdivision_data_fields.map(field => FIELDS[field]);
	}

	return country;
}

// Turns a format such as "%addressLine1\n%addressLine2\n%locality, %administrativeArea %postalCode"
// into rows of the fields Franklin renders, in order.
function parseFormat(format) {
	return format.split('\n')
		.map(line => [...line.matchAll(/%(\w+)/g)].map(([, token]) => FIELDS[token]).filter(Boolean))
		.filter(row => row.length);
}

async function readSubdivisionFiles(dir) {
	const byCountry = new Map();
	for (const file of await readdir(dir)) {
		const text = await readFile(resolve(dir, file), 'utf8');
		const data = JSON.parse(text);
		// JSON.parse moves integer-like keys such as Japan's `10` ahead of `01`,
		// so read the order the file lists them in.
		data.order = [...text.matchAll(/^\t\t(".*?"): [{[]/gm)].map(([, key]) => JSON.parse(key));
		const parents = data.parents || [data.country_code];
		if (!byCountry.has(data.country_code)) {
			byCountry.set(data.country_code, new Map());
		}
		byCountry.get(data.country_code).set(parents.join('|'), data);
	}
	return byCountry;
}

// Returns the subdivision list for `parents` as compact entries:
// [code, name, local name, has children]. Name defaults to the code, and
// trailing empty values are dropped. Lists below the top level go into
// `children`, keyed by their parents, and load on demand.
function collectSubdivisions(parents, groups, fields, override, children) {
	const data = groups.get(parents.join('|'));
	if (!data) {
		return undefined;
	}

	const depth = parents.length;
	let ids = data.order;
	const order = 1 === depth ? override.order?.[fields[0]] : undefined;
	if (order) {
		ids = [...order.filter(id => ids.includes(id)), ...ids.filter(id => !order.includes(id))];
	}

	const entries = ids.map(id => {
		const subdivision = data.subdivisions[id];
		const hasChildren = subdivision.has_children && depth < fields.length;
		if (hasChildren) {
			const path = [...parents, id];
			const list = collectSubdivisions(path, groups, fields, override, children);
			if (list) {
				children[path.join('|')] = list;
			}
		}

		const entry = [
			id,
			subdivision.name && subdivision.name !== id ? subdivision.name : null,
			data.locale && subdivision.local_name && subdivision.local_name !== (subdivision.name || id) ? subdivision.local_name : null,
			hasChildren ? 1 : null,
		];
		while (entry.length > 1 && null === entry[entry.length - 1]) {
			entry.pop();
		}
		return entry;
	});

	return entries;
}

// Lists outside the base bundle load on demand, one chunk per country with
// all of its lists, such as Chilean regions and comunas. Each chunk costs the
// base bundle an import() call, so countries are not split further.
async function writeChildren(topLevel, children) {
	const chunks = new Map();
	const lists = [...Object.entries(topLevel), ...Object.entries(children)].sort(([a], [b]) => a.localeCompare(b));
	for (const [key, list] of lists) {
		const country = key.split('|')[0];
		chunks.set(country, [...(chunks.get(country) || []), [key, list]]);
	}

	const lines = [];
	for (const [country, countryLists] of chunks) {
		await writeFile(resolve(OUTPUT_DIR, 'subdivisions', `${ country }.ts`), textModule({ default: encodeChildren(countryLists) }));
		lines.push(`\t${ country }: () => import('./subdivisions/${ country }'),`);
	}

	await writeFile(resolve(OUTPUT_DIR, 'subdivisions.ts'), `// Generated by scripts/build-data. Do not edit.

const chunks: Record<string, () => Promise<{ default: string }>> = {
${ lines.join('\n') }
};

/** Loads the encoded lists of the country that \`key\` belongs to, such as \`MX\` or \`CL|RM\`. */
export default async function loadSubdivisions(key: string): Promise<string | undefined> {
	const load = chunks[key.split('|')[0]];
	return load ? (await load()).default : undefined;
}
`);

	// A UMD script cannot load chunks, so it includes every country's region
	// list and leaves the fields below them as free text.
	await writeFile(resolve(OUTPUT_DIR, 'subdivisions.umd.ts'), textModule({
		regions: encodeChildren(Object.entries(topLevel).sort(([a], [b]) => a.localeCompare(b))),
	}).replace(/\n$/, `

export default async function loadSubdivisions(key: string): Promise<string | undefined> {
	return key.includes('|') ? undefined : regions;
}
`));
}

// Up to two example postal codes per country from Google's address data
// service, kept only when they match the commerceguys pattern.
async function getPostalCodeExamples(definitions) {
	const results = await mapLimit(Object.entries(definitions), 8, async ([code, definition]) => {
		const json = await fetchText(
			`https://chromium-i18n.appspot.com/ssl-address/data/${ code }`,
			`google/${ code }.json`
		);
		const pattern = new RegExp(`^(?:${ definition.postal_code_pattern })$`);
		const examples = (JSON.parse(json).zipex || '').split(',')
			.filter(example => pattern.test(example))
			.slice(0, 2);
		return [code, examples];
	});

	return Object.fromEntries(results);
}

// Maps each IANA time zone to the one country it belongs to, from zone.tab
// and the old names in `backward`.
async function getTimezones() {
	const text = await fetchText('https://data.iana.org/time-zones/tzdb/zone.tab', 'zone.tab');
	const tz = {};
	for (const line of text.split('\n')) {
		if (!line || line.startsWith('#')) {
			continue;
		}
		const [country, , zone] = line.split('\t');
		tz[zone] = country;
	}
	// Browsers often report an old name, such as Asia/Calcutta for
	// Asia/Kolkata, which zone.tab leaves out. Map each to its zone's country.
	const backward = await fetchText('https://data.iana.org/time-zones/tzdb/backward', 'backward');
	for (const line of backward.split('\n')) {
		const [kind, target, link] = line.split(/\s+/);
		if ('Link' === kind && tz[target] && !tz[link] && link.includes('/')) {
			tz[link] = tz[target];
		}
	}
	return tz;
}

function kb(bytes) {
	return `${ (bytes / 1024).toFixed(1) } KB`;
}
