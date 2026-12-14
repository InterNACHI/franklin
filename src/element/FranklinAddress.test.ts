import { afterEach, describe, expect, test, vi } from 'vitest';
import { defineFranklinAddress } from './FranklinAddress';

defineFranklinAddress();

afterEach(() => document.body.replaceChildren());

function mount(attributes: string) {
	document.body.innerHTML = `<form><franklin-address ${ attributes }></franklin-address></form>`;
	return {
		form: document.querySelector('form')!,
		element: document.querySelector('franklin-address') as HTMLElement & { value: Record<string, string> },
		field: (name: string) => document.querySelector(`[name="shipping[${ name }]"]`) as HTMLInputElement & HTMLSelectElement,
		label: (field: string) => document.querySelector(`label[for="franklin-shipping-${ field }"]`)!.textContent,
	};
}

describe('<franklin-address>', () => {
	test('renders the country\'s fields as named inputs the form submits', () => {
		const { form, field, label } = mount('name="shipping" country="GB" autodetect="off" section="shipping"');

		expect(label('postal_code')).toBe('Postcode');
		expect(label('locality')).toBe('Town/City');
		expect(field('postal_code').autocomplete).toBe('shipping postal-code');

		field('address1').value = '71 Cherry Court';
		const data = Object.fromEntries(new FormData(form));
		expect(data).toMatchObject({ 'shipping[country]': 'GB', 'shipping[address1]': '71 Cherry Court' });
	});

	test('keeps the site\'s classes when a new country rebuilds the fields', () => {
		const { field } = mount(`name="shipping" country="US" autodetect="off" class-names='{"input":"form-input"}'`);
		expect(field('address1').className).toBe('franklin__input form-input');

		field('country').value = 'GB';
		field('country').dispatchEvent(new Event('change', { bubbles: true }));

		expect(field('postal_code').className).toBe('franklin__input form-input');
	});

	test('re-renders for a new country and reports changes', () => {
		const { element, field, label } = mount('name="shipping" country="US" autodetect="off"');
		const onChange = vi.fn<(event: Event) => void>();
		element.addEventListener('franklin-change', onChange);

		field('address1').value = '1 Main St';
		field('address1').dispatchEvent(new Event('input', { bubbles: true }));
		field('country').value = 'JE';
		field('country').dispatchEvent(new Event('change', { bubbles: true }));

		expect(label('locality')).toBe('Parish');
		expect(field('administrative_area')).toBeNull();
		expect(field('address1').value).toBe('1 Main St');
		expect(element.value).toMatchObject({ country: 'JE', address1: '1 Main St' });
		expect((onChange.mock.lastCall![0] as CustomEvent).detail.country).toBe('JE');
	});

	test('normalizes and validates postal codes', () => {
		const { field } = mount('name="shipping" country="NL" autodetect="off"');
		const postcode = field('postal_code');

		postcode.value = '5482kl';
		postcode.dispatchEvent(new Event('focusout', { bubbles: true }));
		expect(postcode.value).toBe('5482 KL');
		expect(postcode.validationMessage).toBe('');

		postcode.value = '54';
		postcode.dispatchEvent(new Event('input', { bubbles: true }));
		expect(postcode.validationMessage).toBe('Enter a valid Postal Code, such as 1234 AB.');
	});
});
