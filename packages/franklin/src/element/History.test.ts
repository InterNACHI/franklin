import { afterEach, describe, expect, test, vi } from 'vitest';
import { defineFranklinAddress } from './FranklinAddress';

// What the server renders on every visit: the checkout's empty address fields.
const page = (tag: string) => `<form><${ tag } name="shipping" autodetect="off">
	<select name="shipping[country]"><option value="US" selected>United States</option><option value="NL">Netherlands</option></select>
	<input name="shipping[address1]"><input name="shipping[address2]">
	<input name="shipping[locality]"><input name="shipping[administrative_area]"><input name="shipping[postal_code]">
</${ tag }></form>`;

const field = (name: string) => document.querySelector(`[name="shipping[${ name }]"]`) as HTMLInputElement & HTMLSelectElement;
const navigation = (type: string) => vi.spyOn(performance, 'getEntriesByType')
	.mockReturnValue([{ type } as unknown as PerformanceEntry]);

afterEach(() => {
	document.body.replaceChildren();
	sessionStorage.clear();
	vi.restoreAllMocks();
});

function fillAndLeave(tag: string) {
	document.body.innerHTML = page(tag);
	defineFranklinAddress(tag);
	field('country').value = 'NL';
	field('country').dispatchEvent(new Event('change', { bubbles: true }));
	field('address1').value = 'Keizersgracht 1';
	field('address1').dispatchEvent(new Event('input', { bubbles: true }));
	field('postal_code').value = '5482kl';
	field('postal_code').dispatchEvent(new Event('focusout', { bubbles: true }));
	window.dispatchEvent(new Event('pagehide'));
	document.body.replaceChildren();
}

describe('Back after submitting', () => {
	test('restores the address the visitor last saw', () => {
		fillAndLeave('franklin-history-1');
		navigation('back_forward');
		document.body.innerHTML = page('franklin-history-2');
		defineFranklinAddress('franklin-history-2');

		expect(Object.fromEntries(new FormData(document.querySelector('form')!))).toMatchObject({
			'shipping[country]': 'NL',
			'shipping[address1]': 'Keizersgracht 1',
			'shipping[postal_code]': '5482 KL',
		});
	});

	test('shows the server\'s values on a fresh visit', () => {
		fillAndLeave('franklin-history-3');
		navigation('navigate');
		document.body.innerHTML = page('franklin-history-4');
		defineFranklinAddress('franklin-history-4');

		expect(field('country').value).toBe('US');
		expect(field('address1').value).toBe('');
	});
});
