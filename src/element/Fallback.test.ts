import { afterEach, describe, expect, test, vi } from 'vitest';
import * as core from '../core';

const breakForm = vi.hoisted(() => ({ when: (_country: string): boolean => false }));
vi.mock('../core', async original => {
	const real = await original<typeof core>();
	return { ...real, getAddressForm: (value: core.AddressValue, options?: core.FormOptions) => {
		if (breakForm.when(value.country)) {
			throw new Error('boom');
		}
		return real.getAddressForm(value, options);
	} };
});

// Region lists outside the US and Canada download on demand, so a failed or
// slow download is a normal path. Tests swap in their own loader.
type Load = (key: string) => Promise<string | undefined>;
const lists = vi.hoisted(() => ({ load: null as null | ((key: string, real: (key: string) => Promise<string | undefined>) => Promise<string | undefined>) }));
vi.mock('../core/subdivision-loader', async original => {
	const real = (await original<{ default: Load }>()).default;
	return { default: (key: string) => lists.load ? lists.load(key, real) : real(key) };
});

const { defineFranklinAddress } = await import('./FranklinAddress');

afterEach(() => {
	document.body.replaceChildren();
	breakForm.when = () => false;
	lists.load = null;
});

// What a server (such as a Blade component) renders: plain, submittable
// controls with Franklin's names, plus a no-JS "update fields" button.
const genericFallback = `
	<form>
		<franklin-address name="shipping" autodetect="off">
			<label for="c">Country</label>
			<select id="c" name="shipping[country]"><option value="US" selected>United States</option><option value="CA">Canada</option><option value="CL">Chile</option></select>
			<label>Address <input name="shipping[address1]" value="1 Main St"></label>
			<label>Line 2 <input name="shipping[address2]"></label>
			<label>City <input name="shipping[locality]"></label>
			<label>State / Province / Region <input name="shipping[administrative_area]"></label>
			<label>Postal code <input name="shipping[postal_code]"></label>
			<button type="submit" name="shipping[_refresh]" value="1" formnovalidate data-franklin-fallback>Update address fields</button>
		</franklin-address>
	</form>`;

const submitted = () => Object.fromEntries(new FormData(document.querySelector('form')!));
const field = (name: string) => document.querySelector(`[name="shipping[${ name }]"]`) as HTMLInputElement & HTMLSelectElement;

describe('fallback inputs', () => {
	test('stay complete and submittable when the element never upgrades', () => {
		document.body.innerHTML = genericFallback.replaceAll('franklin-address', 'franklin-never-defined');
		expect(submitted()).toMatchObject({ 'shipping[country]': 'US', 'shipping[address1]': '1 Main St' });
	});

	test('keep what the user typed or autofilled before the script ran, and map names to codes', () => {
		document.body.innerHTML = genericFallback;
		field('locality').value = 'Cupertino';
		field('administrative_area').value = 'california';
		field('postal_code').value = '95014';
		defineFranklinAddress();

		const element = document.querySelector('franklin-address')!;
		expect(element.hasAttribute('enhanced')).toBe(true);
		expect(field('administrative_area').tagName).toBe('SELECT');
		expect(submitted()).toEqual({
			'shipping[country]': 'US',
			'shipping[address1]': '1 Main St',
			'shipping[address2]': '',
			'shipping[locality]': 'Cupertino',
			'shipping[administrative_area]': 'CA',
			'shipping[postal_code]': '95014',
		});
		expect(element.querySelector('[data-franklin-fallback]')).toBeNull();
	});

	test('a failed first render leaves the server markup untouched and reports it', () => {
		const markup = genericFallback.replaceAll('franklin-address', 'franklin-address-2').replace('value="US" selected', 'value="US"').replace('value="CL"', 'value="CL" selected');
		document.body.innerHTML = markup;
		const before = document.body.innerHTML;
		const address1 = field('address1');
		const onError = vi.fn<(event: Event) => void>();
		document.addEventListener('franklin-error', onError);
		const reportError = vi.spyOn(globalThis, 'reportError').mockImplementation(() => {});
		breakForm.when = country => 'CL' === country;

		defineFranklinAddress('franklin-address-2');

		expect(document.body.innerHTML).toBe(before);
		expect(field('address1')).toBe(address1);
		expect(document.querySelector('franklin-address-2')!.hasAttribute('enhanced')).toBe(false);
		expect(onError).toHaveBeenCalledOnce();
		expect(reportError).toHaveBeenCalledOnce();
		expect(submitted()).toMatchObject({ 'shipping[country]': 'CL', 'shipping[address1]': '1 Main St' });
		document.removeEventListener('franklin-error', onError);
		reportError.mockRestore();
	});

	test('a failure after enhancing puts back plain fields with the current address', () => {
		document.body.innerHTML = genericFallback;
		defineFranklinAddress();
		vi.spyOn(globalThis, 'reportError').mockImplementation(() => {});
		field('postal_code').value = '95014';
		field('postal_code').dispatchEvent(new Event('input', { bubbles: true }));

		breakForm.when = country => 'CA' === country;
		field('country').value = 'CA';
		field('country').dispatchEvent(new Event('change', { bubbles: true }));

		const element = document.querySelector('franklin-address')!;
		expect(element.hasAttribute('enhanced')).toBe(false);
		expect(element.querySelector('[data-franklin-fallback]')).not.toBeNull();
		expect(submitted()).toMatchObject({
			'shipping[country]': 'CA',
			'shipping[address1]': '1 Main St',
			'shipping[locality]': '',
			'shipping[administrative_area]': '',
		});
		expect(Object.keys(submitted())).toEqual(expect.arrayContaining(['shipping[postal_code]', 'shipping[address2]']));
	});

	test('patches matching server markup in place, keeping the focused node', () => {
		// Render what the element itself would render, as a server would.
		document.body.innerHTML = '<form><franklin-address name="shipping" country="GB" autodetect="off"></franklin-address></form>';
		defineFranklinAddress();
		const serverHtml = document.querySelector('form')!.innerHTML.replace(' enhanced=""', '').replace('value="GB"', 'value="GB" selected');
		document.body.innerHTML = `<form>${ serverHtml }</form>`.replaceAll('franklin-address', 'franklin-address-3');
		const address1 = document.querySelector('[name="shipping[address1]"]') as HTMLInputElement;
		address1.focus();
		address1.value = '10 Downing';

		defineFranklinAddress('franklin-address-3');

		expect(document.querySelector('[name="shipping[address1]"]')).toBe(address1);
		expect(document.activeElement).toBe(address1);
		expect(address1.value).toBe('10 Downing');
	});

	test('mapping a region name to its code keeps the city below it', async () => {
		document.body.innerHTML = genericFallback.replaceAll('franklin-address', 'franklin-address-5');
		field('country').value = 'CL';
		field('administrative_area').value = 'Metropolitana de Santiago';
		field('locality').value = 'Providencia';
		defineFranklinAddress('franklin-address-5');

		// Chile's regions load on demand; the name maps once they arrive.
		await vi.waitFor(() => expect(field('administrative_area').value).toBe('RM'));
		expect(submitted()).toMatchObject({ 'shipping[administrative_area]': 'RM', 'shipping[locality]': 'Providencia' });
	});

	test('patching in place keeps the server\'s ids, classes, and label links', () => {
		document.body.innerHTML = `<form><franklin-address-4 name="shipping" autodetect="off"><div>
			<label for="cc">Country</label><select id="cc" class="tw-select" name="shipping[country]"><option value="NL" selected>Netherlands</option></select>
			<label for="a1">Address</label><input id="a1" class="tw-input" name="shipping[address1]">
			<label for="a2">Line 2</label><input id="a2" class="tw-input" name="shipping[address2]">
			<label for="pc">Postcode</label><input id="pc" class="tw-input" name="shipping[postal_code]">
			<label for="ci">City</label><input id="ci" class="tw-input" name="shipping[locality]">
		</div></franklin-address-4></form>`;
		const postcode = field('postal_code');

		defineFranklinAddress('franklin-address-4');

		expect(document.querySelector('franklin-address-4')!.hasAttribute('enhanced')).toBe(true);
		expect(field('postal_code')).toBe(postcode);
		expect(postcode.id).toBe('pc');
		expect(postcode.className).toBe('tw-input');
		expect(postcode.labels![0].textContent).toBe('Postal Code *');
		expect(postcode.required).toBe(true);
	});

	test('patching keeps the chosen country and state when the element\'s options differ from the server\'s', () => {
		// The server lists no preferred countries and labels states its own way.
		document.body.innerHTML = `<form><franklin-address-5 name="shipping" autodetect="off" preferred-countries="CA,US">${
			core.renderAddressHTML({ country: 'US', administrative_area: 'CO' }, { name: 'shipping' }).replace('>Colorado<', '>Colorado (CO)<')
		}</franklin-address-5></form>`;

		defineFranklinAddress('franklin-address-5');

		expect(document.querySelector('franklin-address-5')!.hasAttribute('enhanced')).toBe(true);
		expect(field('country').options[0].value).toBe('CA');
		expect(submitted()).toMatchObject({ 'shipping[country]': 'US', 'shipping[administrative_area]': 'CO' });
	});

	test('choosing a region rechecks a postal code the region narrows', async () => {
		await core.loadSubdivisions(core.createAddress({ country: 'CO' }));
		document.body.innerHTML = `<form><franklin-address-6 name="shipping" autodetect="off">${
			core.renderAddressHTML({ country: 'CO', administrative_area: 'DC', postal_code: '050001' }, { name: 'shipping' })
		}</franklin-address-6></form>`;
		defineFranklinAddress('franklin-address-6');
		expect(field('postal_code').validationMessage).toMatch(/^Enter a valid/);

		field('administrative_area').value = 'ANT';
		field('administrative_area').dispatchEvent(new Event('change', { bubbles: true }));

		expect(field('postal_code').validationMessage).toBe('');
	});
});

describe('region lists that load on demand', () => {
	const page = (tag: string, country: string) => genericFallback
		.replaceAll('franklin-address', tag)
		.replace('value="US" selected', 'value="US"')
		.replace('<option value="CL">Chile</option>', `<option value="CL">Chile</option><option value="${ country }" selected>${ country }</option>`);

	test('a failed download leaves the region a required text input that submits', async () => {
		lists.load = (key, real) => key.startsWith('MX') ? Promise.reject(new Error('offline')) : real(key);
		document.body.innerHTML = page('franklin-address-6', 'MX');
		defineFranklinAddress('franklin-address-6');
		await new Promise(resolve => setTimeout(resolve, 0));

		const region = field('administrative_area');
		expect(document.querySelector('franklin-address-6')!.hasAttribute('enhanced')).toBe(true);
		expect(region.tagName).toBe('INPUT');
		expect(region.required).toBe(true);

		region.value = 'Jalisco';
		region.dispatchEvent(new Event('input', { bubbles: true }));
		expect(submitted()).toMatchObject({ 'shipping[country]': 'MX', 'shipping[administrative_area]': 'Jalisco' });
	});

	test('a slow download keeps what the customer typed and maps it to a code once it arrives', async () => {
		let release = () => {};
		lists.load = (key, real) => key.startsWith('JP') ? new Promise(resolve => {
			release = () => resolve(real(key));
		}) : real(key);
		document.body.innerHTML = page('franklin-address-7', 'JP');
		defineFranklinAddress('franklin-address-7');

		const region = field('administrative_area');
		expect(region.tagName).toBe('INPUT');
		region.value = 'Tokyo';
		region.dispatchEvent(new Event('input', { bubbles: true }));

		release();
		await vi.waitFor(() => expect(field('administrative_area').tagName).toBe('SELECT'));
		expect(submitted()).toMatchObject({ 'shipping[country]': 'JP', 'shipping[administrative_area]': '13' });
	});
});
