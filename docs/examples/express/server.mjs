// Node/Express checkout that works with or without JavaScript.
// npm install express @internachi/franklin
import express from 'express';
import { loadSubdivisions, renderAddressHTML, validateAddress } from '@internachi/franklin/core';

const app = express();
app.use(express.urlencoded({ extended: true })); // parses shipping[country] into req.body.shipping.country
app.use('/franklin', express.static('node_modules/@internachi/franklin/dist'));

app.get('/checkout', async (req, res) => {
	// Start from a saved address, or a country from your CDN, such as Cloudflare's header.
	const address = { country: req.get('CF-IPCountry') || 'US' };
	res.send(await page(address));
});

app.post('/checkout', async (req, res) => {
	const submitted = req.body.shipping || {};

	// "Update address fields" without JavaScript: show the new country's fields.
	if (submitted._refresh) {
		return res.send(await page(submitted));
	}

	await loadSubdivisions({ ...submitted, country: String(submitted.country || '').toUpperCase() });
	const { valid, address, errors } = validateAddress(submitted);
	if (!valid) {
		return res.status(422).send(await page(address, errors));
	}

	// Save `address`: normalized, with subdivision codes and no unused fields.
	res.redirect('/thanks');
});

async function page(address, errors = {}) {
	await loadSubdivisions(address); // so deeper lists, like Chilean comunas, render as selects
	const fields = renderAddressHTML(address, {
		name: 'shipping',
		section: 'shipping',
		preferredCountries: ['US', 'CA'],
		refreshButton: true,
	});
	const messages = Object.values(errors).map(message => `<li>${ escape(message) }</li>`).join('');

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<title>Checkout</title>
	<script type="module" src="/franklin/element.js"></script>
</head>
<body>
	${ messages ? `<ul role="alert">${ messages }</ul>` : '' }
	<form method="post" action="/checkout">
		<!-- Enter in a text field clicks the first submit button; make it this one. -->
		<button type="submit" hidden tabindex="-1" aria-hidden="true"></button>
		<franklin-address name="shipping" section="shipping" preferred-countries="US,CA">${ fields }</franklin-address>
		<button type="submit">Place order</button>
	</form>
</body>
</html>`;
}

function escape(text) {
	return String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

app.listen(3000);
