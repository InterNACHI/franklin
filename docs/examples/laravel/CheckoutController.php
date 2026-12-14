<?php
// A Laravel checkout that works with or without JavaScript, using
// galahad/laravel-addressing to render the fallback fields and validate them.
//
//   composer require galahad/laravel-addressing:^5.0
//   npm install @internachi/franklin
//
// laravel-addressing 5 uses the same commerceguys/addressing release as
// Franklin's data, so the region codes Franklin submits are the codes it
// accepts. Earlier versions reject some of them.
//
// routes/web.php:
//   Route::get('/checkout', [CheckoutController::class, 'show']);
//   Route::post('/checkout', [CheckoutController::class, 'store']);
//
// resources/js/checkout.js:
//   import '@internachi/franklin/element';

namespace App\Http\Controllers;

use Galahad\LaravelAddressing\Entity\Country;
use Galahad\LaravelAddressing\Support\Facades\Addressing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class CheckoutController extends Controller
{
	// commerceguys field => [Franklin field, autocomplete token]
	protected const FIELDS = [
		'addressLine1' => ['address1', 'address-line1'],
		'addressLine2' => ['address2', 'address-line2'],
		'dependentLocality' => ['sublocality', 'address-level3'],
		'locality' => ['locality', 'address-level2'],
		'administrativeArea' => ['administrative_area', 'address-level1'],
		'postalCode' => ['postal_code', 'postal-code'],
		'sortingCode' => ['sorting_code', null],
	];

	public function show(Request $request)
	{
		// After a failed validation or "Update address fields", show what was
		// submitted. Otherwise start from a saved address, or a country from
		// your CDN, such as Cloudflare's header.
		$address = old('shipping') ?? ['country' => $request->header('CF-IPCountry', 'US')];
		$country = Addressing::findCountry((string) ($address['country'] ?? '')) ?? Addressing::country('US');

		return view('checkout', [
			'address' => $address,
			'country' => $country,
			'countries' => Addressing::countries(),
			'fields' => $this->fields($country),
		]);
	}

	public function store(Request $request)
	{
		$submitted = (array) $request->input('shipping', []);
		$country = Addressing::findCountry((string) ($submitted['country'] ?? '')) ?? Addressing::country('US');
		$address = $this->normalize($country, $submitted);

		// "Update address fields" without JavaScript: show the new country's fields.
		if (! empty($submitted['_refresh'])) {
			return back()->withInput(['shipping' => $address]);
		}

		$fields = $this->fields($country);
		$validator = Validator::make(
			['shipping' => $address],
			$this->rules($fields),
			[
				'country_code' => 'Choose a country.',
				'administrative_area_code' => 'Choose a valid :attribute.',
				'postal_code' => 'Enter a valid :attribute.',
			],
			collect($fields)->mapWithKeys(fn ($field) => ["shipping.{$field['name']}" => $field['label']])->all(),
		);

		if ($validator->fails()) {
			return back()->withErrors($validator)->withInput(['shipping' => $address]);
		}

		// Save $address: trimmed, with a region id and no unused fields.
		return redirect('/thanks');
	}

	// The fields this country uses, with Franklin's names and labels. Once the
	// script runs, Franklin puts them in the country's own order.
	protected function fields(Country $country): array
	{
		$format = $country->addressFormat();
		$used = $format->getUsedFields();
		$required = $format->getRequiredFields();

		$types = [
			'dependentLocality' => $format->getDependentLocalityType() ?? 'suburb',
			'locality' => $format->getLocalityType() ?? 'city',
			'administrativeArea' => $format->getAdministrativeAreaType() ?? 'province',
			'postalCode' => $format->getPostalCodeType() ?? 'postal',
		];

		return collect(self::FIELDS)
			->filter(fn ($franklin, $field) => in_array($field, $used, true))
			->map(fn ($franklin, $field) => [
				'name' => $franklin[0],
				'autocomplete' => $franklin[1],
				'label' => $this->label($types[$field] ?? $franklin[0]),
				'required' => in_array($field, $required, true),
				// Region ids and names, when the country has a list. The collection
				// is keyed by the commerceguys id (`CA`, `13`), which Franklin
				// submits; getCode() is the envelope label (`Tokyo`), not the id.
				'options' => 'administrativeArea' === $field
					? $country->administrativeAreas()->map(fn ($area) => $area->getName())->all()
					: [],
			])
			->values()
			->all();
	}

	// "state" => "State", "zip" => "ZIP Code", "town_city" => "Town/City"
	protected function label(string $type): string
	{
		return [
			'address1' => 'Address',
			'address2' => 'Address Line 2',
			'sorting_code' => 'Sorting Code',
			'do_si' => 'Do/Si',
			'town_city' => 'Town/City',
			'village_township' => 'Village/Township',
			'pin' => 'PIN Code',
			'postal' => 'Postal Code',
			'zip' => 'ZIP Code',
		][$type] ?? ucwords(str_replace('_', ' ', $type));
	}

	// Keeps only the fields the country uses, trims them, and turns a region
	// name typed into a text fallback ("California") into its id ("CA").
	protected function normalize(Country $country, array $submitted): array
	{
		$address = ['country' => $country->getCountryCode()];
		foreach ($this->fields($country) as $field) {
			$address[$field['name']] = trim(preg_replace('/\s+/u', ' ', (string) ($submitted[$field['name']] ?? '')));
		}

		if (! empty($address['administrative_area'])) {
			$area = $country->findAdministrativeArea($address['administrative_area']);
			$address['administrative_area'] = $area ? $area->getId() : $address['administrative_area'];
		}
		if (isset($address['postal_code'])) {
			$address['postal_code'] = strtoupper($address['postal_code']);
		}

		return $address;
	}

	// laravel-addressing's rules, plus `required` for the fields this country needs.
	protected function rules(array $fields): array
	{
		$rules = ['shipping.country' => ['required', 'country_code']];
		foreach ($fields as $field) {
			$rules["shipping.{$field['name']}"] = array_filter([
				$field['required'] ? 'required' : 'nullable',
				'string',
				'max:255',
				'administrative_area' === $field['name'] ? 'administrative_area_code:shipping.country' : null,
				// Uses the region's pattern where it narrows the country's, as Franklin does.
				'postal_code' === $field['name'] ? 'postal_code:shipping.country,shipping.administrative_area' : null,
			]);
		}

		return $rules;
	}
}
