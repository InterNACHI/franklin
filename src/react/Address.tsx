import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, ReactNode, RefObject } from 'react';
import { changeAddress, createAddress, detectCountries, getAddressForm, getCountryOptions, normalizeField, validateField } from '../core';
import { classFor, dividerAfter } from '../core/classes';
import { loadSubdivisionLists } from '../core/data';
import { restoredAddress, saveAddress } from '../core/history';
import type { AddressValue, ClassNames, Field, FieldConfig, FormOptions, Option } from '../core';

export interface AddressProps extends FormOptions {
	/** Prefix of the submitted input names: `address[country]`, `address[locality]`, and so on. */
	name?: string;
	/**
	 * The address, for a controlled component. Pair it with `onChange`. An
	 * uncontrolled field restores the visitor's address after Back; a
	 * controlled one leaves that to your state.
	 */
	value?: Partial<AddressValue>;
	/** The starting address, for an uncontrolled component. */
	defaultValue?: Partial<AddressValue>;
	onChange?: (value: AddressValue) => void;
	/** The country when the value has none. It wins over detection. Defaults to the detected country, else `US`. */
	defaultCountry?: string;
	/** Countries listed first in the country select. */
	preferredCountries?: string[];
	/** Puts the visitor's likely countries first and selects the likeliest. Defaults to `true`. */
	autodetect?: boolean;
	/** Checks postal codes against the country's format. Defaults to `true`. */
	validate?: boolean;
	/**
	 * Called when Franklin fails. It then renders plain country, street,
	 * city, region, and postcode fields holding the last address, so the form
	 * still submits. The error is also passed to `reportError()`.
	 */
	onError?: (error: unknown) => void;
	/** Classes to add, by part. Franklin's `franklin__*` classes stay. */
	classNames?: ClassNames;
}

/**
 * An address input that lays out, labels, and validates its fields for the
 * selected country. Inputs are named `name[field]`, so a plain form submits
 * them. If rendering or an event handler throws, it falls back to plain
 * fields instead of breaking the page.
 */
export function Address(props: AddressProps) {
	const lastRef = useRef<AddressValue | null>(null);
	return (
		<AddressBoundary props={ props } lastRef={ lastRef }>
			<AddressFields { ...props } lastRef={ lastRef } />
		</AddressBoundary>
	);
}

function AddressFields(props: AddressProps & { lastRef: RefObject<AddressValue | null> }) {
	const {
		name = 'address',
		onChange,
		defaultCountry = 'US',
		preferredCountries = [],
		autodetect = true,
		validate = true,
		locale,
		labels,
		section,
	} = props;

	// Detect only in the browser. The server and hydration see no detected
	// countries, so a server-rendered page hydrates with the markup it was sent,
	// and React renders again with the likeliest country.
	const inBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false);
	const detected = useMemo(() => (inBrowser && autodetect ? detectCountries() : []), [inBrowser, autodetect]);

	// An address without a country uses the given default, else the likeliest
	// country, else the US, until the visitor picks one.
	const fallbackCountry = props.defaultCountry || detected[0] || defaultCountry;
	// After Back, an uncontrolled field shows the address the visitor last saw.
	// Like detection, this waits for hydration.
	const restored = useMemo(() => (inBrowser ? restoredAddress(name) : null), [inBrowser, name]);
	const [internal, setInternal] = useState<Partial<AddressValue> | null>(null);
	const controlled = undefined !== props.value;
	const options: FormOptions = { locale, labels, section };
	// The form's value holds codes from its lists, so each select shows one of
	// its options.
	const given = createAddress(controlled ? props.value : (internal ?? restored ?? props.defaultValue ?? {}), fallbackCountry);
	// Written during render on purpose: when rendering this address throws,
	// the error boundary's fallback still submits what the customer chose.
	const { lastRef } = props;
	// oxlint-disable-next-line react/refs
	lastRef.current = given;
	const form = getAddressForm(given, options);
	const { value } = form;
	// oxlint-disable-next-line react/refs
	lastRef.current = value;

	// A controlled component restores nothing after Back, so saves nothing.
	useEffect(() => {
		if (controlled) {
			return;
		}
		const save = () => {
			if (lastRef.current) {
				saveAddress(name, lastRef.current);
			}
		};
		window.addEventListener('pagehide', save);
		return () => window.removeEventListener('pagehide', save);
	}, [name, lastRef, controlled]);

	// Error boundaries don't see errors thrown in event handlers, so rethrow
	// them during render, where the boundary catches them.
	const [, setCrash] = useState<null>(null);
	const guard = <Args extends unknown[]>(handler: (...args: Args) => void) => (...args: Args) => {
		try {
			handler(...args);
		} catch (error) {
			setCrash(() => {
				throw error;
			});
		}
	};

	// Load lists below the top level, such as Chilean comunas, then render again
	const [, setLoaded] = useState(0);
	const pending = form.pending.join(',');
	useEffect(() => {
		if (!pending) {
			return;
		}
		let active = true;
		loadSubdivisionLists(pending.split(',')).then(() => active && setLoaded(count => count + 1));
		return () => {
			active = false;
		};
	}, [pending]);

	const preferred = [...detected, ...preferredCountries].join();
	const countryOptions = useMemo(
		() => getCountryOptions({ locale, preferred: preferred.split(',') }),
		[locale, preferred]
	);

	const cls = (part: Parameters<typeof classFor>[0], required = false) => classFor(part, props.classNames, required);

	const update = (field: Field | 'country', next: string) => {
		const changed = changeAddress(value, field, next);
		if (changed === value) {
			return;
		}
		if (!controlled) {
			setInternal(changed);
		}
		onChange?.(changed);
	};

	const id = (field: string) => `franklin-${ name }-${ field }`;
	const inputName = (field: string) => `${ name }[${ field }]`;

	const column = (field: Field | 'country', label: string, required: boolean, control: ReactNode) => (
		<div key={ field } className={ cls('column') }>
			<label className={ cls('label', required) } htmlFor={ id(field) }>{ label }</label>
			{ control }
		</div>
	);

	const renderSelect = (field: Field | 'country', label: string, required: boolean, choices: Option[]) => column(field, label, required, (
		<select
			className={ cls('select') }
			id={ id(field) }
			name={ inputName(field) }
			value={ value[field] }
			required={ required }
			autoComplete={ 'country' === field ? autocomplete('country', section) : form.fields[field as Field]?.autocomplete }
			onChange={ guard((e: ChangeEvent<HTMLSelectElement>) => update(field, e.target.value)) }
		>
			{ /* Preferred countries appear twice, so the key includes the position */ }
			{ choices.map((choice, index) => [
				<option key={ `${ index }-${ choice.value }` } value={ choice.value }>{ choice.label }</option>,
				dividerAfter(choices, index) && <hr key="divider" />,
			]) }
		</select>
	));

	const renderInput = (config: FieldConfig) => {
		const field = config.name;
		const check = (input: HTMLInputElement, text: string) => {
			if (validate) {
				input.setCustomValidity(validateField(value, field, text, labels));
			}
		};

		return column(field, config.label, config.required, (
			<input
				className={ cls('input') }
				type="text"
				id={ id(field) }
				name={ inputName(field) }
				value={ value[field] }
				required={ config.required }
				autoComplete={ config.autocomplete }
				autoCorrect="off"
				spellCheck={ false }
				onChange={ guard((e: ChangeEvent<HTMLInputElement>) => {
					check(e.target, e.target.value);
					update(field, e.target.value);
				}) }
				onBlur={ guard((e: ChangeEvent<HTMLInputElement>) => {
					const normalized = normalizeField(value.country, field, e.target.value);
					check(e.target, normalized);
					update(field, normalized);
				}) }
			/>
		));
	};

	return (
		<div className={ cls('grid') }>
			<div className={ cls('row') }>
				{ renderSelect('country', labels?.country ?? 'Country', true, countryOptions) }
			</div>
			{ form.rows.map(row => (
				<div key={ row.join() } className={ cls('row') }>
					{ row.map(field => {
						const config = form.fields[field]!;
						return config.options
							? renderSelect(field, config.label, config.required, config.options)
							: renderInput(config);
					}) }
				</div>
			)) }
		</div>
	);
}

interface BoundaryProps {
	props: AddressProps;
	lastRef: RefObject<AddressValue | null>;
	children: ReactNode;
}

class AddressBoundary extends Component<BoundaryProps, { failed: boolean }> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error: unknown) {
		try {
			this.props.props.onError?.(error);
		} finally {
			if ('function' === typeof globalThis.reportError) {
				globalThis.reportError(error);
			} else {
				console.error(error);
			}
		}
	}

	render() {
		if (!this.state.failed) {
			return this.props.children;
		}
		const { props, lastRef } = this.props;
		return <PlainFields name={ props.name || 'address' } section={ props.section } value={ lastRef.current ?? startingAddress(props) } classNames={ props.classNames } />;
	}
}

// The last resort after a failure: plain fields that cover every country's
// required fields, using as little of Franklin as possible. The server
// validates and normalizes what they submit.
const PLAIN_FIELDS: [Field, string, string][] = [
	['address1', 'Address line 1', 'address-line1'],
	['address2', 'Address line 2', 'address-line2'],
	['locality', 'City / Town', 'address-level2'],
	['administrative_area', 'State / Province / Region', 'address-level1'],
	['postal_code', 'Postal code', 'postal-code'],
];

function PlainFields({ name, value, section, classNames }: { name: string; value: Partial<AddressValue>; section?: string; classNames?: ClassNames }) {
	const id = (field: string) => `franklin-${ name }-${ field }`;
	let countries: Option[] = [];
	try {
		countries = getCountryOptions();
	} catch {
		// Fall back to a text field for the country code
	}

	return (
		<div className={ `${ classFor('grid', classNames) } franklin__grid--plain` }>
			<div className={ classFor('column', classNames) }>
				<label className={ classFor('label', classNames, true) } htmlFor={ id('country') }>Country</label>
				{ countries.length ? (
					<select className={ classFor('select', classNames) } id={ id('country') } name={ `${ name }[country]` } defaultValue={ value.country } required autoComplete={ autocomplete('country', section) }>
						{ countries.map(option => <option key={ option.value } value={ option.value }>{ option.label }</option>) }
					</select>
				) : (
					<input className={ classFor('input', classNames) } id={ id('country') } name={ `${ name }[country]` } defaultValue={ value.country } required autoComplete={ autocomplete('country', section) } />
				) }
			</div>
			{ PLAIN_FIELDS.map(([field, label, token]) => (
				<div key={ field } className={ classFor('column', classNames) }>
					<label className={ classFor('label', classNames, 'address1' === field) } htmlFor={ id(field) }>{ label }</label>
					<input className={ classFor('input', classNames) } type="text" id={ id(field) } name={ `${ name }[${ field }]` } defaultValue={ value[field] ?? '' } required={ 'address1' === field } autoComplete={ autocomplete(token, section) } />
				</div>
			)) }
		</div>
	);
}

function startingAddress(props: AddressProps): Partial<AddressValue> {
	const value = props.value ?? props.defaultValue ?? {};
	return { ...value, country: value.country || props.defaultCountry || 'US' };
}

function autocomplete(token: string, section?: string): string {
	return section ? `${ section } ${ token }` : token;
}


function subscribeToNothing(): () => void {
	return () => {};
}
