import CodeSample from './CodeSample.jsx';
import { Table, TableCell, TableHeading } from './css/Table.jsx';

export default function Docs() {
	return (
		<div className="max-w-screen-lg mx-auto">
			<h2 className="tracking-tight font-extrabold sm:leading-none text-3xl lg:text-5xl xl:text-6xl">
				Usage
			</h2>

			<p className="my-6 text-xl">
				One package, <code className="font-mono">@internachi/franklin</code>, with three entry points:
			</p>

			<ul className="text-lg list-disc pl-8 my-4 space-y-2">
				<li><code className="font-mono">@internachi/franklin/react</code>: the <code className="font-mono">{'<Address>'}</code> component.</li>
				<li><code className="font-mono">@internachi/franklin/element</code>: the <code className="font-mono">{'<franklin-address>'}</code> custom element, for any page.</li>
				<li><code className="font-mono">@internachi/franklin</code>: the framework-neutral core, for servers and your own UI.</li>
			</ul>

			<p className="text-lg">
				Every country submits the same field names, so you always get an <code>administrative_area</code> and
				a <code>postal_code</code>, even where they're called "state" and "ZIP code." Region values are
				the codes <a className="underline text-blue-500" href="https://github.com/commerceguys/addressing">commerceguys/addressing</a> and
				Laravel Addressing validate.
			</p>

			<h3 className="tracking-tight font-semibold sm:leading-none text-xl text-gray-500 mt-8 mb-4">React</h3>

			<CodeSample className="my-4" code={ `
				import { Address } from '@internachi/franklin/react';

				<Address
					name="shipping"
					section="shipping"
					preferredCountries={ ['US', 'CA'] }
					defaultValue={{ country: 'US', administrative_area: 'CO' }}
					onChange={ value => setAddress(value) }
				/>
			` } />

			<Table className="my-4">
				<thead>
					<tr>
						<TableHeading>Prop</TableHeading>
						<TableHeading>Default</TableHeading>
						<TableHeading>Notes</TableHeading>
					</tr>
				</thead>
				<tbody>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">name</TableCell>
						<TableCell className="font-mono">"address"</TableCell>
						<TableCell>Prefix of the submitted names: <code>address[country]</code>, <code>address[locality]</code>, …</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">value</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>The address, for a controlled component. Pair it with <code>onChange</code>.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">defaultValue</TableCell>
						<TableCell className="font-mono">{'{}'}</TableCell>
						<TableCell>The starting address, for an uncontrolled component. After Back, it shows the address the visitor last entered.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">onChange</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>Called with the whole address whenever a field changes.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">defaultCountry</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>Country used when the address has none. Wins over detection; without it Franklin uses the detected country, else US.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">preferredCountries</TableCell>
						<TableCell className="font-mono">[]</TableCell>
						<TableCell>Country codes listed first in the country select, above a divider.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">autodetect</TableCell>
						<TableCell className="font-mono">true</TableCell>
						<TableCell>Lists the visitor's likely countries first, from their time zone and browser languages, and selects the likeliest.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">validate</TableCell>
						<TableCell className="font-mono">true</TableCell>
						<TableCell>Checks postal codes against the country's (and region's) format.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">locale</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>BCP 47 locale such as "ja". Translates country names and switches countries like Japan to their local layout.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">labels</TableCell>
						<TableCell className="font-mono">{'{}'}</TableCell>
						<TableCell>Labels by field type, such as <code>{"{ postcode: 'Code postal' }"}</code>.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">section</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>"shipping" or "billing", to prefix autocomplete tokens so a page can hold two addresses.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">classNames</TableCell>
						<TableCell className="font-mono">{'{}'}</TableCell>
						<TableCell>Classes to add, by part: grid, row, column, label, input, select. Franklin's own classes stay.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">onError</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>Called if Franklin fails. It then renders plain fields holding the last address, so the form still submits.</TableCell>
					</tr>
				</tbody>
			</Table>

			<h3 className="tracking-tight font-semibold sm:leading-none text-xl text-gray-500 mt-8 mb-4">Web component</h3>

			<p className="text-lg">
				Put the fields your server renders inside <code className="font-mono">{'<franklin-address>'}</code>. The element
				upgrades them in place, so the form still works if JavaScript is off or the script fails
				(<a className="underline text-blue-500" href="element.html">see it working</a>, and
				<a className="underline text-blue-500" href="https://github.com/InterNACHI/franklin/tree/main/docs/examples">server examples</a>).
				Without a build step, load one pinned script from unpkg.
			</p>

			<CodeSample className="my-4" language="html" code={ `
				<script src="https://unpkg.com/@internachi/franklin@1.0.0/dist/element.umd.js"></script>
				<!-- or, with a bundler: import '@internachi/franklin/element'; -->

				<form method="post">
					<franklin-address name="shipping" section="shipping" preferred-countries="US,CA">
						<!-- controls named shipping[country], shipping[address1], …
						     for example from renderAddressHTML() -->
					</franklin-address>
				</form>
			` } />

			<Table className="my-4">
				<thead>
					<tr>
						<TableHeading>Attribute</TableHeading>
						<TableHeading>Default</TableHeading>
						<TableHeading>Notes</TableHeading>
					</tr>
				</thead>
				<tbody>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">name</TableCell>
						<TableCell className="font-mono">"address"</TableCell>
						<TableCell>Prefix of the submitted names, as in React.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">country</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>Starting country when the inner controls have none.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">preferred-countries</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>Comma-separated country codes listed first.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">autodetect</TableCell>
						<TableCell className="font-mono">on</TableCell>
						<TableCell>Set to "off" to skip detection.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">locale</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>As in React.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">labels</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>JSON object of labels by field type.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">section</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>As in React.</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold font-mono">class-names</TableCell>
						<TableCell className="font-mono">—</TableCell>
						<TableCell>JSON object of classes by part, the same shape as <code>classNames</code>.</TableCell>
					</tr>
				</tbody>
			</Table>

			<p className="text-lg">
				Once upgraded, the element has an <code>enhanced</code> attribute and removes children marked
				<code>data-franklin-fallback</code>, such as a no-JavaScript "Update address fields" button.
				It fires <code>franklin-change</code> with the address as <code>event.detail</code>, and
				<code>franklin-error</code> if it fails, after which the plain fields keep working. Its
				<code>value</code> property reads and sets the address.
			</p>

			<h3 className="tracking-tight font-semibold sm:leading-none text-xl text-gray-500 mt-8 mb-4">On the server</h3>

			<CodeSample className="my-4" code={ `
				import { loadSubdivisions, renderAddressHTML, validateAddress } from '@internachi/franklin';

				// The fallback fields, ready for <franklin-address name="shipping">
				await loadSubdivisions(address);
				const html = renderAddressHTML(address, { name: 'shipping', refreshButton: true });

				// On submit: normalized address, or a message per field
				await loadSubdivisions(req.body.shipping);
				const { valid, address, errors } = validateAddress(req.body.shipping);
			` } />

			<h3 className="tracking-tight font-semibold sm:leading-none text-xl text-gray-500 mt-8 mb-4">
				Data Format
			</h3>
			
			<Table className="my-4">
				<thead>
					<tr>
						<TableHeading>
							Field
						</TableHeading>
						<TableHeading>
							About
						</TableHeading>
					</tr>
				</thead>
				<tbody>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							country
						</TableCell>
						<TableCell>
							2-character country code (always present)
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							address1
						</TableCell>
						<TableCell>
							Line 1 of the address (always present)
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							address2
						</TableCell>
						<TableCell>
							Line 2 of the address
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							administrative_area
						</TableCell>
						<TableCell>
							Usually represents a major subdivision of the country. In the United States,
							this is the "state." In Canada, this is the "province." Where Franklin offers a list,
							the value is the same subdivision code that commerceguys/addressing and
							Laravel Addressing validate, such as "CO" or "RM."
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							locality
						</TableCell>
						<TableCell>
							Usually represents a smaller subdivision of the country. In many places, this
							would be a city or town. In Chile, it is the comuna.
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							sublocality
						</TableCell>
						<TableCell>
							An even smaller subdivision of the country.
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							postal_code
						</TableCell>
						<TableCell>
							Usually used as a mail delivery code. In the United States, this is the
							"zip code."
						</TableCell>
					</tr>
					<tr>
						<TableCell className="text-blue-800 font-semibold">
							sorting_code
						</TableCell>
						<TableCell>
							Usually used as an additional mail delivery code.
						</TableCell>
					</tr>
				</tbody>
			</Table>
			
			<h3 className="tracking-tight font-semibold sm:leading-none text-xl text-gray-500 mt-8 mb-4">Styling</h3>

			<p className="text-lg">
				Franklin adds no styles. Every part has a class: <code>franklin__grid</code>, <code>franklin__row</code>,
				<code>franklin__column</code>, <code>franklin__label</code>, <code>franklin__input</code>, and
				<code>franklin__select</code>. Required fields' labels also get <code>franklin__label--required</code>,
				so you choose how to mark them. Add your own classes, such as Tailwind's, with <code>classNames</code>:
			</p>

			<CodeSample className="my-4" code={ `
				<Address
					classNames={{
						grid: 'space-y-2',
						row: 'flex gap-2',
						column: 'flex-1',
						label: 'block',
						input: 'mt-1 block w-full rounded-md border-gray-300',
						select: 'mt-1 block w-full rounded-md border-gray-300',
					}}
				/>

				/* CSS */
				.franklin__label--required::after { content: ' *'; }
			` } />
		</div>
	);
}
