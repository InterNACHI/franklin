import { changeAddress, createAddress, detectCountries, FIELDS, getAddressForm, getCountryOptions, loadSubdivisions, normalizeField, validateField } from '../core';
import { classFor, dividerAfter } from '../core/classes';
import { restoredAddress, saveAddress } from '../core/history';
import type { AddressForm, AddressValue, ClassNames, ClassPart, Field, FormOptions, Option } from '../core';

type Control = HTMLInputElement | HTMLSelectElement;

// Server-side rendering imports this module where HTMLElement doesn't exist.
// The class only needs it once the browser constructs an element.
const Base = ('undefined' === typeof HTMLElement ? class {} : HTMLElement) as typeof HTMLElement;

/**
 * `<franklin-address>`: progressive enhancement of server-rendered address inputs.
 *
 * ```html
 * <franklin-address name="shipping" section="shipping">
 *   <!-- any controls named shipping[country], shipping[address1], ... -->
 *   <button data-franklin-fallback ...>Update address fields</button>
 * </franklin-address>
 * ```
 *
 * - Reads its starting address from the controls inside it, so what the
 *   server rendered, the browser restored, or the user typed before the
 *   script loaded is kept.
 * - Builds the enhanced form off-document and swaps it in only when the
 *   build succeeds. When the server markup already has the same controls
 *   in the same order, it patches them in place instead of replacing them.
 * - Removes `[data-franklin-fallback]` children once enhanced.
 * - Never throws out of a callback. On a failure it reports a
 *   `franklin-error` event and leaves (or puts back) plain inputs.
 */
export class FranklinAddress extends Base {
	static observedAttributes = ['name', 'country', 'locale', 'section', 'preferred-countries', 'autodetect', 'labels', 'class-names'];

	#value: AddressValue | null = null;
	#detected: string[] | null = null;
	#fallbackOnly: Node[] = [];
	#enhanced = false;
	#failed = false;

	constructor() {
		super();
		this.addEventListener('change', event => this.#guard('change', () => this.#onControl(event, 'change')));
		this.addEventListener('input', event => this.#guard('input', () => this.#onControl(event, 'input')));
		this.addEventListener('focusout', event => this.#guard('focusout', () => this.#onControl(event, 'focusout')));
	}

	get value(): AddressValue {
		return this.#value ?? this.#readControls();
	}

	set value(next: Partial<AddressValue>) {
		this.#guard('value', () => {
			this.#value = createAddress(next, this.value.country);
			this.#render();
		});
	}

	// Saves the address when the page is hidden, so Back can restore it.
	#save = () => this.#guard('save', () => {
		if (this.#enhanced && this.#value) {
			saveAddress(this.#name, this.#value);
		}
	});

	connectedCallback() {
		window.addEventListener('pagehide', this.#save);
		// A classic script in <head> connects the element before the parser
		// has added its children. Wait for them, or we would render a second
		// set of fields beside the server's.
		if ('loading' === document.readyState) {
			document.addEventListener('DOMContentLoaded', () => this.isConnected && this.#guard('enhance', () => this.#render()), { once: true });
			return;
		}
		this.#guard('enhance', () => this.#render());
	}

	disconnectedCallback() {
		window.removeEventListener('pagehide', this.#save);
	}

	attributeChangedCallback() {
		if (this.#enhanced) {
			this.#guard('render', () => this.#render());
		}
	}

	get #name() {
		return this.getAttribute('name') || 'address';
	}

	#detect(): string[] {
		if (null === this.#detected) {
			this.#detected = 'off' === this.getAttribute('autodetect') ? [] : detectCountries();
		}
		return this.#detected;
	}

	#controls(root: ParentNode = this): Map<string, Control> {
		const prefix = `${ this.#name }[`;
		const found = new Map<string, Control>();
		for (const control of root.querySelectorAll<Control>('input, select')) {
			if (control.name.startsWith(prefix) && control.name.endsWith(']')) {
				found.set(control.name.slice(prefix.length, -1), control);
			}
		}
		return found;
	}

	// The fallback's current values, which can differ from what the server
	// sent: the user may have typed, or the browser restored or autofilled.
	#readControls(): AddressValue {
		const controls = this.#controls();
		const read: Partial<AddressValue> = {};
		for (const field of ['country', ...FIELDS] as const) {
			const control = controls.get(field);
			if (control?.value) {
				read[field] = control.value.trim();
			}
		}
		if (read.country) {
			read.country = read.country.toUpperCase();
		}
		// After Back, the controls may be empty or hold the server's old
		// values; the address the visitor last saw wins.
		return createAddress(restoredAddress(this.#name) ?? read, this.getAttribute('country') || this.#detect()[0] || 'US');
	}

	#json<T>(attribute: string): T | undefined {
		try {
			return JSON.parse(this.getAttribute(attribute) || 'null') || undefined;
		} catch {
			return undefined;
		}
	}

	// Classes to add, by part, from the `class-names` JSON attribute; the same
	// shape as renderAddressHTML()'s `classNames`.
	#cls(part: ClassPart, required = false) {
		return classFor(part, this.#json<ClassNames>('class-names'), required);
	}

	#options(): FormOptions {
		const labels = this.#json<Record<string, string>>('labels');
		const section = this.getAttribute('section');
		return {
			locale: this.getAttribute('locale') || undefined,
			labels,
			section: 'shipping' === section || 'billing' === section ? section : undefined,
		};
	}

	#guard(phase: string, work: () => void) {
		if (this.#failed) {
			return;
		}
		try {
			work();
		} catch (error) {
			this.#fail(phase, error);
		}
	}

	#fail(phase: string, error: unknown) {
		this.#failed = true;
		if (this.#enhanced) {
			// We already removed the server's markup; put back plain fields
			// that hold every field any country requires.
			try {
				this.replaceChildren(safeForm((part, required) => this.#cls(part, required), this.#name, this.#value, this.querySelector('select'), this.#options().section), ...this.#fallbackOnly);
			} catch {
				// Leave whatever is there; its inputs still submit.
			}
		}
		this.#enhanced = false;
		this.removeAttribute('enhanced');
		this.dispatchEvent(new CustomEvent('franklin-error', { bubbles: true, detail: { phase, error } }));
		if ('function' === typeof globalThis.reportError) {
			globalThis.reportError(error);
		} else {
			console.error(error);
		}
	}

	#onControl(event: Event, type: 'change' | 'input' | 'focusout') {
		if (!this.#enhanced || event.target === this) {
			return;
		}
		const control = event.target as Control;
		const field = [...this.#controls()].find(([, c]) => c === control)?.[0] as Field | 'country' | undefined;
		if (!field) {
			return;
		}
		if ('change' === type && control instanceof HTMLSelectElement) {
			this.#update(field, control.value, true);
		} else if ('input' === type && control instanceof HTMLInputElement) {
			this.#update(field, control.value, false);
			this.#check(field as Field, control);
		} else if ('focusout' === type && control instanceof HTMLInputElement) {
			control.value = normalizeField(this.value.country, field as Field, control.value);
			this.#update(field, control.value, false);
			this.#check(field as Field, control);
		}
	}

	#check(field: Field, input: HTMLInputElement) {
		input.setCustomValidity(validateField(this.value, field, input.value, this.#options().labels));
	}

	#update(field: Field | 'country', next: string, rerender: boolean) {
		const changed = changeAddress(this.value, field, next);
		if (changed === this.#value) {
			return;
		}
		this.#value = changed;
		if (rerender) {
			this.#render();
		}
		this.dispatchEvent(new CustomEvent('franklin-change', { bubbles: true, detail: changed }));
	}

	#render() {
		const options = this.#options();
		// A fallback text field may hold a name, such as "California", where
		// Franklin shows a list of codes; the form's value holds the code.
		const form = getAddressForm(this.value, options);
		const { value } = form;

		if (form.pending.length) {
			loadSubdivisions(value, options).then(() => this.#guard('render', () => this.#render()));
		}

		// Build everything before touching the page, so an exception leaves
		// the current inputs in place.
		const grid = this.#build(value, form, options);

		const focused = this.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
		if (!this.#enhanced) {
			this.#fallbackOnly = [...this.querySelectorAll('[data-franklin-fallback]')];
		}
		if (!this.#patch(grid)) {
			this.replaceChildren(grid);
		} else {
			this.#fallbackOnly.forEach(node => node.parentNode?.removeChild(node));
		}
		this.#value = value;
		this.#enhanced = true;
		this.setAttribute('enhanced', '');

		// A region can narrow the postal code pattern, so recheck it.
		const postalCode = this.#controls().get('postal_code');
		if (postalCode instanceof HTMLInputElement) {
			this.#check('postal_code', postalCode);
		}

		if (focused && !this.contains(focused) && focused.id) {
			(this.querySelector(`#${ CSS.escape(focused.id) }`) as HTMLElement | null)?.focus();
		}
	}

	// When the page already has the same controls in the same order, update
	// them in place: focus, the caret, and autofill state survive.
	#patch(grid: HTMLElement): boolean {
		const current = [...this.#controls()];
		const next = [...this.#controls(grid)];
		if (current.length !== next.length || current.some(([field, c], i) => field !== next[i][0] || c.tagName !== next[i][1].tagName)) {
			return false;
		}
		current.forEach(([, old], i) => {
			const fresh = next[i][1];
			// Keep the server's `id` and `class`, so its labels stay linked
			// and its styles still apply.
			for (const attribute of ['required', 'autocomplete', 'spellcheck', 'autocorrect']) {
				const set = fresh.getAttribute(attribute);
				if (null === set) {
					old.removeAttribute(attribute);
				} else {
					old.setAttribute(attribute, set);
				}
			}
			// Read before moving the options, which empties `fresh`.
			const wanted = fresh.value;
			if (old instanceof HTMLSelectElement && optionsKey(old) !== optionsKey(fresh as HTMLSelectElement)) {
				old.replaceChildren(...fresh.children);
			}
			// Usually equal; differs when the options changed, or a restored
			// address or a mapped code replaces what the server rendered.
			if (old.value !== wanted) {
				old.value = wanted;
			}
			const label = fresh.labels?.[0] ?? grid.querySelector(`label[for="${ CSS.escape(fresh.id) }"]`);
			const oldLabel = old.labels?.[0];
			if (oldLabel && label) {
				oldLabel.classList.toggle('franklin__label--required', label.classList.contains('franklin__label--required'));
				if (oldLabel.contains(old)) {
					// The label wraps its control, so replace only its text.
					[...oldLabel.childNodes].filter(node => Node.TEXT_NODE === node.nodeType).forEach(node => node.remove());
					oldLabel.prepend(`${ label.textContent } `);
				} else {
					oldLabel.textContent = label.textContent;
				}
			}
		});
		return true;
	}

	#build(value: AddressValue, form: AddressForm, options: FormOptions) {
		const name = this.#name;
		const preferred = (this.getAttribute('preferred-countries') || '').split(',').map(code => code.trim().toUpperCase()).filter(Boolean);
		const cls = (part: ClassPart, required = false) => this.#cls(part, required);
		const grid = element('div', cls('grid'));

		const countryRow = element('div', cls('row'));
		countryRow.append(select(cls, name, 'country', options.labels?.country ?? 'Country', true,
			options.section ? `${ options.section } country` : 'country',
			getCountryOptions({ locale: options.locale, preferred: [...this.#detect(), ...preferred] }), value.country));
		grid.append(countryRow);

		for (const row of form.rows) {
			const rowElement = element('div', cls('row'));
			for (const field of row) {
				const config = form.fields[field]!;
				rowElement.append(config.options
					? select(cls, name, field, config.label, config.required, config.autocomplete, config.options, value[field])
					: input(cls, name, field, config.label, config.required, config.autocomplete, value[field]));
			}
			grid.append(rowElement);
		}
		return grid;
	}
}

type Cls = (part: ClassPart, required?: boolean) => string;

function optionsKey(select: HTMLSelectElement) {
	return [...select.options].map(option => `${ option.value }\u0000${ option.text }`).join('\u0001');
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	el.className = className;
	return el;
}

function select(cls: Cls, name: string, field: string, label: string, required: boolean, autocomplete: string, choices: Option[], value: string) {
	const id = `franklin-${ name }-${ field }`;
	const control = element('select', cls('select'));
	control.id = id;
	control.name = `${ name }[${ field }]`;
	control.required = required;
	control.autocomplete = autocomplete as AutoFill;
	choices.forEach((choice, index) => {
		const option = document.createElement('option');
		option.value = choice.value;
		option.textContent = choice.label;
		control.append(option);
		if (dividerAfter(choices, index)) {
			control.append(document.createElement('hr'));
		}
	});
	control.value = value;
	return column(cls, id, label, required, control);
}

function input(cls: Cls, name: string, field: string, label: string, required: boolean, autocomplete: string, value: string) {
	const id = `franklin-${ name }-${ field }`;
	const control = element('input', cls('input'));
	control.type = 'text';
	control.id = id;
	control.name = `${ name }[${ field }]`;
	control.value = value;
	control.required = required;
	control.autocomplete = autocomplete as AutoFill;
	control.spellcheck = false;
	control.setAttribute('autocorrect', 'off');
	return column(cls, id, label, required, control);
}

function column(cls: Cls, id: string, label: string, required: boolean, control: HTMLElement) {
	const wrapper = element('div', cls('column'));
	const labelElement = element('label', cls('label', required));
	labelElement.htmlFor = id;
	labelElement.textContent = label;
	wrapper.append(labelElement, control);
	return wrapper;
}

// The last resort after a failure: no country data, just the fields every
// country's required set falls within. The server validates and normalizes.
const SAFE_FIELDS: [Field, string, string][] = [
	['address1', 'Address line 1', 'address-line1'],
	['address2', 'Address line 2', 'address-line2'],
	['locality', 'City / Town', 'address-level2'],
	['administrative_area', 'State / Province / Region', 'address-level1'],
	['postal_code', 'Postal code', 'postal-code'],
];

function safeForm(cls: Cls, name: string, value: AddressValue | null, countrySelect: HTMLSelectElement | null, section: string | undefined) {
	const token = (autofill: string) => section ? `${ section } ${ autofill }` : autofill;
	const grid = element('div', `${ cls('grid') } franklin__grid--safe`);
	const country = countrySelect?.cloneNode(true) as HTMLSelectElement | undefined;
	if (country) {
		country.value = value?.country ?? country.value;
		grid.append(column(cls, country.id, 'Country', true, country));
	} else {
		grid.append(input(cls, name, 'country', 'Country code', true, token('country'), value?.country ?? ''));
	}
	for (const [field, label, autofill] of SAFE_FIELDS) {
		grid.append(input(cls, name, field, label, 'address1' === field, token(autofill), value?.[field] ?? ''));
	}
	return grid;
}

/** Registers `<franklin-address>`, unless the page already has. */
export function defineFranklinAddress(tag = 'franklin-address') {
	if ('undefined' !== typeof customElements && !customElements.get(tag)) {
		customElements.define(tag, class extends FranklinAddress {});
	}
}
