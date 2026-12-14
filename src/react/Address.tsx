import React, { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, ComponentType, ReactNode, RefObject } from 'react';
import { changeAddress, createAddress, detectCountries, getAddressForm, getCountryOptions, normalizeField, validateField } from '../core';
import { loadSubdivisionLists } from '../core/data';
import { restoredAddress, saveAddress } from '../core/history';
import type { AddressValue, Field, FieldConfig, FormOptions, Option } from '../core';

type ClassNameKey = 'grid' | 'gridRow' | 'gridColumn' | 'label' | 'select' | 'option' | 'input';

export interface AddressComponents {
	Grid: ComponentType<{ className?: string; children?: ReactNode }>;
	GridRow: ComponentType<{ className?: string; children?: ReactNode }>;
	GridColumn: ComponentType<{ className?: string; children?: ReactNode }>;
	Label: ComponentType<{ className?: string; label: string; required: boolean; labelProps: { htmlFor: string } }>;
	Select: ComponentType<{ className?: string; children?: ReactNode; selectProps: Record<string, unknown> }>;
	Option: ComponentType<{ className?: string; label: string; optionProps: { value: string; disabled: boolean } }>;
	Input: ComponentType<{ className?: string; inputProps: Record<string, unknown> }>;
}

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
	/** The country when the value has none and nothing is detected. Defaults to `US`. */
	defaultCountry?: string;
	/** Countries listed first in the country select. */
	preferredCountries?: string[];
	/** Puts the visitor's likely countries first and selects the likeliest. Defaults to `true`. */
	autodetect?: boolean;
	/** Marks required fields `required`. Defaults to `true`. */
	enforceRequired?: boolean;
	/** Checks postal codes against the country's format. Defaults to `true`. */
	validate?: boolean;
	/**
	 * Called when Franklin fails. It then renders plain country, street,
	 * city, region, and postcode fields holding the last address, so the form
	 * still submits. The error is also passed to `reportError()`.
	 */
	onError?: (error: unknown) => void;
	classNames?: Partial<Record<ClassNameKey, string>>;
	components?: Partial<AddressComponents>;
}

const Wrapper: AddressComponents['Grid'] = ({ className, children }) => <div className={ className }>{ children }</div>;

const defaultComponents: AddressComponents = {
	Grid: Wrapper,
	GridRow: Wrapper,
	GridColumn: Wrapper,
	Label: ({ className, label, required, labelProps }) => (
		<label className={ className } { ...labelProps }>{ label }{ required ? ' *' : '' }</label>
	),
	Select: ({ className, children, selectProps }) => <select className={ className } { ...selectProps }>{ children }</select>,
	Option: ({ className, label, optionProps }) => <option className={ className } { ...optionProps }>{ label }</option>,
	Input: ({ className, inputProps }) => <input className={ className } type="text" { ...inputProps } />,
};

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
		enforceRequired = true,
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

	const components = { ...defaultComponents, ...props.components };
	const classNames = (key: ClassNameKey) => props.classNames?.[key] ?? `franklin__${ key }`;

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

	const { Grid, GridRow, GridColumn, Label, Select, Option: OptionComponent, Input } = components;

	const renderSelect = (field: Field | 'country', label: string, required: boolean, choices: Option[]) => (
		<GridColumn key={ field } className={ classNames('gridColumn') }>
			<Label label={ label } required={ required } labelProps={ { htmlFor: id(field) } } className={ classNames('label') } />
			<Select
				className={ classNames('select') }
				selectProps={ {
					id: id(field),
					name: inputName(field),
					value: value[field],
					required: enforceRequired && required,
					autoComplete: 'country' === field ? autocomplete('country', section) : form.fields[field as Field]?.autocomplete,
					onChange: guard((e: ChangeEvent<HTMLSelectElement>) => update(field, e.target.value)),
				} }
			>
				{ /* Preferred countries appear twice, so the key includes the position */ }
				{ choices.map((choice, index) => (
					<OptionComponent
						key={ `${ index }-${ choice.value }` }
						label={ choice.label }
						optionProps={ { value: choice.value, disabled: true === choice.disabled } }
						className={ classNames('option') }
					/>
				)) }
			</Select>
		</GridColumn>
	);

	const renderInput = (config: FieldConfig) => {
		const field = config.name;
		const required = enforceRequired && config.required;
		const check = (input: HTMLInputElement, text: string) => {
			if (validate) {
				input.setCustomValidity(validateField(value, field, text, labels));
			}
		};

		return (
			<GridColumn key={ field } className={ classNames('gridColumn') }>
				<Label label={ config.label } required={ required } labelProps={ { htmlFor: id(field) } } className={ classNames('label') } />
				<Input
					className={ classNames('input') }
					inputProps={ {
						id: id(field),
						name: inputName(field),
						value: value[field],
						required,
						'aria-required': required,
						title: config.examples ? `e.g. ${ config.examples.join(' or ') }` : config.label,
						autoComplete: config.autocomplete,
						autoCorrect: 'off',
						spellCheck: false,
						onChange: guard((e: ChangeEvent<HTMLInputElement>) => {
							check(e.target, e.target.value);
							update(field, e.target.value);
						}),
						onBlur: guard((e: ChangeEvent<HTMLInputElement>) => {
							const normalized = normalizeField(value.country, field, e.target.value);
							check(e.target, normalized);
							update(field, normalized);
						}),
					} }
				/>
			</GridColumn>
		);
	};

	return (
		<Grid className={ classNames('grid') }>
				<GridRow className={ classNames('gridRow') }>
					{ renderSelect('country', labels?.country ?? 'Country', true, countryOptions) }
				</GridRow>
				{ form.rows.map(row => (
					<GridRow key={ row.join() } className={ classNames('gridRow') }>
						{ row.map(field => {
							const config = form.fields[field]!;
							return config.options
								? renderSelect(field, config.label, config.required, config.options)
								: renderInput(config);
						}) }
					</GridRow>
				)) }
		</Grid>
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

function PlainFields({ name, value, section, classNames = {} }: { name: string; value: Partial<AddressValue>; section?: string; classNames?: AddressProps['classNames'] }) {
	const id = (field: string) => `franklin-${ name }-${ field }`;
	const className = (key: ClassNameKey) => classNames[key] ?? `franklin__${ key }`;
	let countries: Option[] = [];
	try {
		countries = getCountryOptions();
	} catch {
		// Fall back to a text field for the country code
	}

	return (
		<div className={ `${ className('grid') } franklin__grid--plain` }>
			<div className={ className('gridColumn') }>
				<label className={ className('label') } htmlFor={ id('country') }>Country *</label>
				{ countries.length ? (
					<select className={ className('select') } id={ id('country') } name={ `${ name }[country]` } defaultValue={ value.country } required autoComplete={ autocomplete('country', section) }>
						{ countries.map(option => <option key={ option.value } value={ option.value }>{ option.label }</option>) }
					</select>
				) : (
					<input className={ className('input') } id={ id('country') } name={ `${ name }[country]` } defaultValue={ value.country } required autoComplete={ autocomplete('country', section) } />
				) }
			</div>
			{ PLAIN_FIELDS.map(([field, label, token]) => (
				<div key={ field } className={ className('gridColumn') }>
					<label className={ className('label') } htmlFor={ id(field) }>{ 'address1' === field ? `${ label } *` : label }</label>
					<input className={ className('input') } type="text" id={ id(field) } name={ `${ name }[${ field }]` } defaultValue={ value[field] ?? '' } required={ 'address1' === field } autoComplete={ autocomplete(token, section) } />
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

export default Address;

function subscribeToNothing(): () => void {
	return () => {};
}
