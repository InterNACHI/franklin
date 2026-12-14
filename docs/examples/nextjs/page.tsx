// app/checkout/page.tsx: a Next.js App Router checkout that works without JavaScript.
// The page is a server component; the form posts to a server action, which
// runs whether or not the browser ran any script.
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Script from 'next/script';
import { loadSubdivisions, renderAddressHTML, validateAddress } from '@internachi/franklin';
import type { AddressValue } from '@internachi/franklin';
import type { FranklinAddressAttributes } from '@internachi/franklin/element';

declare module 'react' {
	namespace JSX {
		interface IntrinsicElements {
			'franklin-address': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & FranklinAddressAttributes;
		}
	}
}

type State = { address: Partial<AddressValue>; errors: Record<string, string> };

export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
	const params = await searchParams;
	const country = params['shipping[country]'] || (await headers()).get('x-vercel-ip-country') || 'US';
	const errors = params.error ? { form: params.error } : {};
	return <CheckoutForm state={{ address: { ...pick(params), country }, errors }} />;
}

async function CheckoutForm({ state }: { state: State }) {
	await loadSubdivisions({ country: 'US', ...state.address } as AddressValue);
	const fields = renderAddressHTML(state.address, { name: 'shipping', section: 'shipping', refreshButton: true });

	return (
		<>
			{/* A module script: browsers that can't run it keep the server's inputs. */}
			<Script type="module" src="/franklin/element.js" strategy="afterInteractive" />
			{Object.keys(state.errors).length > 0 && (
				<ul role="alert">{Object.values(state.errors).map(message => <li key={message}>{message}</li>)}</ul>
			)}
			<form action={placeOrder}>
				<button type="submit" hidden tabIndex={-1} aria-hidden="true" />
				{/* React leaves the element's children alone after hydration because they come from a string. */}
				<franklin-address name="shipping" section="shipping" preferred-countries="US,CA"
					dangerouslySetInnerHTML={{ __html: fields }} suppressHydrationWarning />
				<button type="submit">Place order</button>
			</form>
		</>
	);
}

async function placeOrder(form: FormData) {
	'use server';
	const submitted = pick(Object.fromEntries(form) as Record<string, string>);

	// "Update address fields" without JavaScript: reload with the new country's fields.
	if (form.get('shipping[_refresh]')) {
		redirect(`/checkout?${ new URLSearchParams(Object.entries(submitted).map(([k, v]) => [`shipping[${ k }]`, v])) }`);
	}

	await loadSubdivisions({ country: 'US', ...submitted } as AddressValue);
	const { valid, address, errors } = validateAddress(submitted);
	if (!valid) {
		// Use useActionState in a client wrapper to show `errors` without a reload;
		// this redirect keeps the no-JavaScript path working.
		redirect(`/checkout?${ new URLSearchParams(Object.entries(address).map(([k, v]) => [`shipping[${ k }]`, v])) }&error=${ encodeURIComponent(Object.values(errors).join(' ')) }`);
	}

	// Save `address`, then:
	redirect('/thanks');
}

// Turns { 'shipping[locality]': 'Paris' } into { locality: 'Paris' }.
function pick(entries: Record<string, string>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(entries)) {
		const match = /^shipping\[(\w+)\]$/.exec(key);
		if (match && '_refresh' !== match[1]) {
			out[match[1]] = value;
		}
	}
	return out;
}
