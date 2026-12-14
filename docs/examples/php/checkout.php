<?php
// A PHP checkout without Laravel, using commerceguys/addressing directly.
// composer require commerceguys/addressing symfony/validator
//
// Pin the same commerceguys release Franklin's data comes from (see
// COMMERCEGUYS_VERSION in Franklin's scripts/build-data/index.mjs), so the
// subdivision codes the element submits are the codes this server accepts.

require __DIR__.'/vendor/autoload.php';

use CommerceGuys\Addressing\Address;
use CommerceGuys\Addressing\AddressFormat\AddressFormatRepository;
use CommerceGuys\Addressing\Country\CountryRepository;
use CommerceGuys\Addressing\Subdivision\SubdivisionRepository;
use CommerceGuys\Addressing\Validator\Constraints\AddressFormatConstraint;
use CommerceGuys\Addressing\Validator\Constraints\CountryConstraint;
use Symfony\Component\Validator\Validation;

$countries = new CountryRepository();
$formats = new AddressFormatRepository();
$subdivisions = new SubdivisionRepository();

$submitted = $_POST['shipping'] ?? ['country' => $_SERVER['HTTP_CF_IPCOUNTRY'] ?? 'US'];
$country = strtoupper(trim($submitted['country'] ?? 'US'));
$errors = [];

if ('POST' === $_SERVER['REQUEST_METHOD'] && empty($submitted['_refresh'])) {
	// Accept a region name from a text fallback, as well as a code.
	$region = trim($submitted['administrative_area'] ?? '');
	foreach ($subdivisions->getList([$country]) as $code => $name) {
		if (0 === strcasecmp($region, $code) || 0 === strcasecmp($region, $name)) {
			$region = $code;
		}
	}

	// Map Franklin's names onto commerceguys' Address. Fields the country
	// doesn't use are dropped first, because AddressFormatConstraint rejects them.
	$used = $formats->get($country)->getUsedFields();
	$value = fn (string $field, string $key) => in_array($field, $used, true) ? trim($submitted[$key] ?? '') : '';
	$address = (new Address())
		->withCountryCode($country)
		->withAddressLine1($value('addressLine1', 'address1'))
		->withAddressLine2($value('addressLine2', 'address2'))
		->withAdministrativeArea(in_array('administrativeArea', $used, true) ? $region : '')
		->withLocality($value('locality', 'locality'))
		->withDependentLocality($value('dependentLocality', 'sublocality'))
		->withPostalCode(strtoupper($value('postalCode', 'postal_code')))
		->withSortingCode($value('sortingCode', 'sorting_code'));

	$validator = Validation::createValidator();
	$violations = $validator->validate($country, new CountryConstraint());
	if (!count($violations)) {
		// Franklin doesn't render name or organization fields.
		$violations = $validator->validate($address, new AddressFormatConstraint(['fieldOverrides' => new \CommerceGuys\Addressing\AddressFormat\FieldOverrides([
			'givenName' => 'hidden', 'additionalName' => 'hidden', 'familyName' => 'hidden', 'organization' => 'hidden',
		])]));
	}
	foreach ($violations as $violation) {
		$errors[] = $violation->getPropertyPath().': '.$violation->getMessage();
	}

	if (!$errors) {
		// Save $address, then:
		header('Location: /thanks', true, 303);
		exit;
	}
}

$e = fn ($text) => htmlspecialchars((string) $text, ENT_QUOTES);
$format = $formats->get($country);
$required = $format->getRequiredFields();
// commerceguys field => [Franklin name, autocomplete token]
$fields = [
	'addressLine1' => ['address1', 'address-line1', 'Address'],
	'addressLine2' => ['address2', 'address-line2', 'Address Line 2'],
	'locality' => ['locality', 'address-level2', ucfirst($format->getLocalityType() ?? 'City')],
	'administrativeArea' => ['administrative_area', 'address-level1', ucfirst($format->getAdministrativeAreaType() ?? 'Province')],
	'postalCode' => ['postal_code', 'postal-code', 'zip' === $format->getPostalCodeType() ? 'ZIP Code' : 'Postal Code'],
];
?>
<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<title>Checkout</title>
	<script type="module" src="/franklin/element.js"></script>
</head>
<body>
<?php if ($errors): ?>
	<ul role="alert"><?php foreach ($errors as $error): ?><li><?= $e($error) ?></li><?php endforeach ?></ul>
<?php endif ?>
<form method="post">
	<button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
	<franklin-address name="shipping" section="shipping" preferred-countries="US,CA">
		<label for="franklin-shipping-country">Country *</label>
		<select id="franklin-shipping-country" name="shipping[country]" required autocomplete="shipping country">
<?php foreach ($countries->getList() as $code => $name): ?>
			<option value="<?= $e($code) ?>"<?= $code === $country ? ' selected' : '' ?>><?= $e($name) ?></option>
<?php endforeach ?>
		</select>
<?php foreach ($format->getUsedFields() as $field): if (!isset($fields[$field])) continue; [$name, $token, $label] = $fields[$field]; $id = "franklin-shipping-$name"; $isRequired = in_array($field, $required, true); ?>
		<label for="<?= $id ?>"><?= $e($label.($isRequired ? ' *' : '')) ?></label>
<?php $list = 'administrativeArea' === $field ? $subdivisions->getList([$country]) : []; if ($list): ?>
		<select id="<?= $id ?>" name="shipping[<?= $name ?>]" autocomplete="shipping <?= $token ?>"<?= $isRequired ? ' required' : '' ?>>
			<option value="">--</option>
<?php foreach ($list as $code => $subdivision): ?>
			<option value="<?= $e($code) ?>"<?= $code === ($submitted[$name] ?? '') ? ' selected' : '' ?>><?= $e($subdivision) ?></option>
<?php endforeach ?>
		</select>
<?php else: ?>
		<input id="<?= $id ?>" name="shipping[<?= $name ?>]" value="<?= $e($submitted[$name] ?? '') ?>" autocomplete="shipping <?= $token ?>"<?= $isRequired ? ' required' : '' ?>>
<?php endif; endforeach ?>
		<button type="submit" name="shipping[_refresh]" value="1" formnovalidate data-franklin-fallback>Update address fields</button>
	</franklin-address>
	<button type="submit">Place order</button>
</form>
</body>
</html>
