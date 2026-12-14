import { getCountry } from './data';
import { getLabel } from './labels';
import type { Field } from './types';

/**
 * Cleans up a value the way the country writes it. Every field is trimmed and
 * has repeated spaces collapsed. Postal codes are also uppercased, lose a
 * typed country prefix (`FI-00100` becomes `00100`), and get the country's
 * usual space (`5482kl` becomes `5482 KL`).
 */
export function normalizeField(countryCode: string, field: Field, value: string): string {
	let normalized = value.replace(/[\s\uFEFF\xA0]+/g, ' ').trim();

	const postalCode = getCountry(countryCode).postalCode;
	if ('postal_code' !== field || !postalCode || !normalized) {
		return normalized;
	}

	normalized = normalized.toUpperCase();
	const matches = (candidate: string) => postalCodePattern(postalCode.pattern).test(candidate);

	const prefix = postalCode.prefix?.trim().replace(/-$/, '');
	if (prefix && !matches(normalized) && normalized.startsWith(prefix)) {
		const stripped = normalized.slice(prefix.length).replace(/^[\s-]/, '');
		if (matches(stripped)) {
			normalized = stripped;
		}
	}

	const spaced = withUsualSpace(normalized, postalCode.examples);
	if (spaced && matches(spaced)) {
		normalized = spaced;
	}

	return normalized;
}

/**
 * Returns why a value is invalid, or an empty string when it is valid or
 * empty. Required fields are left to the browser's own `required` check.
 * The server should validate too.
 */
export function validateField(countryCode: string, field: Field, value: string, labels?: Record<string, string>): string {
	const country = getCountry(countryCode);
	if ('postal_code' !== field || !country.postalCode || !value.trim()) {
		return '';
	}

	if (postalCodePattern(country.postalCode.pattern).test(normalizeField(countryCode, field, value))) {
		return '';
	}

	const label = getLabel(country, field, labels);
	const [example] = country.postalCode.examples || [];
	return example
		? `Enter a valid ${ label }, such as ${ example }.`
		: `Enter a valid ${ label }.`;
}

const patterns = new Map<string, RegExp>();

function postalCodePattern(pattern: string): RegExp {
	if (!patterns.has(pattern)) {
		patterns.set(pattern, new RegExp(`^(?:${ pattern })$`));
	}
	return patterns.get(pattern)!;
}

// When every example has one space with the same number of characters after
// it (`1234 AB`, `EC1Y 8SY`), puts a space in the same place in a value typed
// without one.
function withUsualSpace(value: string, examples: string[] = []): string | null {
	if (value.includes(' ') || !examples.length) {
		return null;
	}

	const tails = new Set(examples.map(example => {
		const parts = example.split(' ');
		return 2 === parts.length ? parts[1].length : -1;
	}));
	const [tail] = tails;
	if (1 !== tails.size || tail < 1 || value.length <= tail) {
		return null;
	}

	return `${ value.slice(0, -tail) } ${ value.slice(-tail) }`;
}
