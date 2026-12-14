{{-- resources/views/checkout.blade.php --}}
<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<title>Checkout</title>
	{{-- Vite emits a module script, which browsers that can't run it skip, keeping the fallback. --}}
	@vite('resources/js/checkout.js')
</head>
<body>
@if ($errors->any())
	<ul role="alert">
		@foreach ($errors->all() as $error)
			<li>{{ $error }}</li>
		@endforeach
	</ul>
@endif

<form method="post" action="/checkout">
	@csrf
	{{-- Enter in a text field clicks the first submit button; make it this one. --}}
	<button type="submit" hidden tabindex="-1" aria-hidden="true"></button>

	<franklin-address name="shipping" section="shipping" preferred-countries="US,CA">
		<label for="franklin-shipping-country">Country *</label>
		<select id="franklin-shipping-country" name="shipping[country]" required autocomplete="shipping country">
			@foreach ($countries as $code => $option)
				<option value="{{ $code }}" @selected($code === $country->getCountryCode())>{{ $option->getName() }}</option>
			@endforeach
		</select>

		@foreach ($fields as $field)
			@php($id = "franklin-shipping-{$field['name']}")
			<label for="{{ $id }}">{{ $field['label'] }}{{ $field['required'] ? ' *' : '' }}</label>
			@if ($field['options'])
				<select id="{{ $id }}" name="shipping[{{ $field['name'] }}]" autocomplete="shipping {{ $field['autocomplete'] }}" @required($field['required'])>
					<option value="">--</option>
					@foreach ($field['options'] as $code => $name)
						<option value="{{ $code }}" @selected((string) $code === ($address[$field['name']] ?? ''))>{{ $name }}</option>
					@endforeach
				</select>
			@else
				<input id="{{ $id }}" name="shipping[{{ $field['name'] }}]" value="{{ $address[$field['name']] ?? '' }}"
					autocomplete="{{ $field['autocomplete'] ? "shipping {$field['autocomplete']}" : 'off' }}" @required($field['required'])>
			@endif
		@endforeach

		<button type="submit" name="shipping[_refresh]" value="1" formnovalidate data-franklin-fallback>Update address fields</button>
	</franklin-address>

	<button type="submit">Place order</button>
</form>
</body>
</html>
