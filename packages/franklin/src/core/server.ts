import { FIELDS, createAddress, getAddressForm, getCountryOptions } from './address';
import { getCountry, hasCountry } from './data';
import { getLabel } from './labels';
import { normalizeField, validateField } from './validate';
import type { AddressValue, Field, FormOptions, Option } from './types';

export interface RenderOptions extends FormOptions {
	/** The inputs' name prefix: `shipping` gives `shipping[address1]`. Default `address`. */
	name?: string;
	/** Countries listed first in the country select. */
	preferredCountries?: string[];
	/** Extra classes, by part. The `franklin__*` classes are always kept. */
	classNames?: Partial<Record<'grid' | 'row' | 'column' | 'label' | 'input' | 'select', string>>;
	/**
	 * Adds a no-JavaScript "Update address fields" submit button, named
	 * `{name}[_refresh]`. The element removes it once it takes over. Pass
	 * the button text, or `true` for the English default.
	 */
	refreshButton?: boolean | string;
}

/**
 * Renders the address fields as an HTML string: the same controls, names,
 * ids, and order `<franklin-address>` renders, so the element upgrades the
 * markup in place. Put it inside `<franklin-address name="…">`.
 *
 * Only US and Canadian regions ship with the code. For other countries,
 * region fields and the fields below them, such as Chilean comunas, render
 * as selects only after `await loadSubdivisions(value)`; otherwise they are
 * text inputs, which still submit.
 */
export function renderAddressHTML(value: Partial<AddressValue>, options: RenderOptions = {}): string {
	const name = options.name || 'address';
	const address = createAddress(value);
	const form = getAddressForm(address, options);
	const css = options.classNames || {};
	const cls = (base: string, extra?: string) => extra ? `${ base } ${ extra }` : base;

	const control = (field: Field | 'country', label: string, required: boolean, autocomplete: string, choices: Option[] | undefined, examples?: string[]) => {
		const id = `franklin-${ name }-${ field }`;
		const attrs = `id="${ esc(id) }" name="${ esc(`${ name }[${ field }]`) }"${ required ? ' required' : '' } autocomplete="${ esc(autocomplete) }"`;
		const current = address[field];
		const body = choices
			? `<select class="${ esc(cls('franklin__select', css.select)) }" ${ attrs }>${ choices.map(choice =>
				`<option class="franklin__option" value="${ esc(choice.value) }"${ choice.disabled ? ' disabled' : '' }${ choice.value === current && !choice.disabled ? ' selected' : '' }>${ esc(choice.label) }</option>`).join('') }</select>`
			: `<input class="${ esc(cls('franklin__input', css.input)) }" type="text" ${ attrs } value="${ esc(current) }" spellcheck="false" autocorrect="off" title="${ esc(examples ? `e.g. ${ examples.join(' or ') }` : label) }">`;
		return `<div class="${ esc(cls('franklin__gridColumn', css.column)) }"><label class="${ esc(cls('franklin__label', css.label)) }" for="${ esc(id) }">${ esc(required ? `${ label } *` : label) }</label>${ body }</div>`;
	};

	const row = (columns: string) => `<div class="${ esc(cls('franklin__gridRow', css.row)) }">${ columns }</div>`;

	let html = `<div class="${ esc(cls('franklin__grid', css.grid)) }">`;
	html += row(control('country', options.labels?.country ?? 'Country', true,
		options.section ? `${ options.section } country` : 'country',
		getCountryOptions({ locale: options.locale, preferred: options.preferredCountries })));
	for (const fields of form.rows) {
		html += row(fields.map(field => {
			const config = form.fields[field]!;
			return control(field, config.label, config.required, config.autocomplete, config.options, config.examples);
		}).join(''));
	}
	html += '</div>';

	if (options.refreshButton) {
		const text = 'string' === typeof options.refreshButton ? options.refreshButton : 'Update address fields';
		html += `<button type="submit" name="${ esc(`${ name }[_refresh]`) }" value="1" formnovalidate data-franklin-fallback>${ esc(text) }</button>`;
	}
	return html;
}

export interface AddressValidation {
	/** True when `errors` is empty. */
	valid: boolean;
	/**
	 * The address to save: trimmed and normalized, region names turned into
	 * codes, and fields the country doesn't use emptied.
	 */
	address: AddressValue;
	/** A message per invalid field, such as `{ postal_code: 'Enter a valid ZIP Code, such as 95014.' }`. */
	errors: Partial<Record<Field | 'country', string>>;
}

/**
 * Checks a submitted address against its country's rules: a known country,
 * required fields, postal code format, and choices from the country's lists.
 * It accepts any input the fallback or the element can submit, including
 * extra fields and region names instead of codes. For any country but the
 * US and Canada, `await loadSubdivisions(value)` first, or its region
 * fields are only checked as required text and names stay names.
 */
export function validateAddress(input: Partial<Record<string, unknown>>, options: FormOptions = {}): AddressValidation {
	const errors: AddressValidation['errors'] = {};
	const text = (key: string) => 'string' === typeof input[key] ? (input[key] as string) : '';

	const country = text('country').trim().toUpperCase();
	if (!hasCountry(country)) {
		errors.country = country ? 'Choose a country from the list.' : 'Choose a country.';
	}

	let address = createAddress({ country: country || 'US' });
	const used = new Set(getAddressForm(address, options).rows.flat());
	for (const field of FIELDS) {
		address[field] = used.has(field) ? normalizeField(address.country, field, text(field)) : '';
	}

	// Walk the subdivision fields top-down, turning names into codes. Assign
	// directly rather than with changeAddress, which clears dependent fields.
	for (const field of getCountry(address.country).subdivisionFields || []) {
		const config = getAddressForm(address, options).fields[field];
		if (!config?.options || !address[field]) {
			continue;
		}
		const wanted = address[field].toLowerCase();
		const choice = config.options.find(option => !option.disabled && option.value &&
			(option.value.toLowerCase() === wanted || option.label.toLowerCase() === wanted));
		if (choice) {
			address = { ...address, [field]: choice.value };
		} else {
			errors[field] = `Choose a ${ getLabel(getCountry(address.country), field, options.labels) } from the list.`;
		}
	}

	const form = getAddressForm(address, options);
	for (const field of form.rows.flat()) {
		const config = form.fields[field]!;
		if (errors[field]) {
			continue;
		}
		if (config.required && !address[field]) {
			errors[field] = `Enter a ${ config.label }.`;
			continue;
		}
		const message = validateField(address.country, field, address[field], options.labels);
		if (message) {
			errors[field] = message;
		}
	}

	return { valid: 0 === Object.keys(errors).length, address, errors };
}

function esc(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
