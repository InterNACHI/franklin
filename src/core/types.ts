/** The address fields Franklin renders, besides the country. */
export type Field =
	| 'address1'
	| 'address2'
	| 'administrative_area'
	| 'locality'
	| 'sublocality'
	| 'postal_code'
	| 'sorting_code';

/**
 * An address. Every country uses the same keys, so `administrative_area`
 * holds a US state, a Japanese prefecture, or a Chilean region. For fields
 * with a list of choices, the value is the commerceguys/addressing
 * subdivision code, such as `CA` or `RM`.
 */
export type AddressValue = { country: string } & Record<Field, string>;

/** `[code, name, local name, has children]`; the name defaults to the code. */
export type SubdivisionEntry = [string, (string | null)?, (string | null)?, (1 | null)?];

export interface CountryData {
	name: string;
	layout: Field[][];
	localLayout?: Field[][];
	locale?: string;
	required: Field[];
	types?: Partial<Record<Field, string>>;
	/** `subdivisions` maps a top-level subdivision code to the pattern that replaces `pattern` there. */
	postalCode?: { pattern: string; prefix?: string; examples?: string[]; subdivisions?: Record<string, string> };
	defaults?: Partial<Record<Field, string>>;
	subdivisionFields?: Field[];
	subdivisions?: SubdivisionEntry[];
}

export interface Option {
	value: string;
	label: string;
	/** A preferred country, listed before the rest. Render a divider after the last one. */
	preferred?: boolean;
}

/** The parts of the form that take classes. */
export type ClassPart = 'grid' | 'row' | 'column' | 'label' | 'input' | 'select';

/**
 * Classes to add, by part. Franklin always keeps its own `franklin__{part}`
 * class, plus `franklin__label--required` on a required field's label.
 */
export type ClassNames = Partial<Record<ClassPart, string>>;

export interface FieldConfig {
	name: Field;
	label: string;
	required: boolean;
	/** The `autocomplete` token, including any `shipping` or `billing` section. */
	autocomplete: string;
	/** Choices for the field. When set, render a select instead of a text input. */
	options?: Option[];
	/** Up to two examples of a valid value, such as postal codes. */
	examples?: string[];
}

export interface AddressForm {
	country: string;
	/** The address to show: list fields hold a code from their list, or ''. */
	value: AddressValue;
	/** Fields in the order the country writes them, grouped into rows. */
	rows: Field[][];
	fields: Partial<Record<Field, FieldConfig>>;
	/**
	 * Subdivision lists the form needs that have not loaded yet. Call
	 * `loadSubdivisions(value)` and build the form again when it resolves.
	 */
	pending: string[];
}

export interface FormOptions {
	/** BCP 47 locale for labels, country names, and local layouts, such as `ja`. */
	locale?: string;
	/** Labels by field type, such as `{ postcode: 'Code postal' }`. See `defaultLabels`. */
	labels?: Record<string, string>;
	/** Prefixes `autocomplete` tokens so a page can hold two addresses. */
	section?: 'shipping' | 'billing';
}
