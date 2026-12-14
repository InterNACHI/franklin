import { countryForTimezone, hasCountry } from './data';

/**
 * Guesses the visitor's likely countries, most likely first: the country of
 * their device's time zone, then the regions in their browser languages
 * (`nl-BE` suggests Belgium). Returns an empty list when nothing is known.
 */
export function detectCountries(): string[] {
	const found: string[] = [];

	try {
		const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		const country = timezone && countryForTimezone(timezone);
		if (country) {
			found.push(country);
		}
	} catch {
		// No time zone support
	}

	const languages = 'undefined' === typeof navigator ? [] : (navigator.languages || [navigator.language]);
	for (const language of languages) {
		const region = /^[a-z]{2,3}(?:-[a-z]{4})?-([a-z]{2})(?:-|$)/i.exec(language || '')?.[1];
		if (region) {
			found.push(region.toUpperCase());
		}
	}

	return [...new Set(found)].filter(hasCountry);
}
