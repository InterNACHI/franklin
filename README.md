# Franklin

[Try the demo](https://internachi.github.io/franklin/)

Franklin is an address input that renders the right fields for every country: their order,
labels, required rules, postal code formats, and region lists. It ships as a React component,
a custom element for any page, and a framework-neutral core for servers.

Country formats and region codes come from
[commerceguys/addressing](https://github.com/commerceguys/addressing), the library behind
[Laravel Addressing](https://github.com/glhd/laravel-addressing), so a server using either one
accepts what Franklin submits.

## Usage

```sh
npm install @internachi/franklin
```

- `@internachi/franklin/react` exports the `<Address>` component (React 18 or 19).
- `@internachi/franklin/element` registers the `<franklin-address>` custom element.
- `@internachi/franklin` exports the core: `getAddressForm()`, `normalizeField()`,
  `validateField()`, and, for servers, `renderAddressHTML()` and `validateAddress()`.

```jsx
import { Address } from '@internachi/franklin/react';

<Address name="shipping" section="shipping" preferredCountries={ ['US', 'CA'] } onChange={ setAddress } />
```

Without a build step, load one pinned script and put your server's fields inside the element:

```html
<script src="https://unpkg.com/@internachi/franklin@1.0.0/dist/element.umd.js"></script>

<form method="post">
	<franklin-address name="shipping" section="shipping" preferred-countries="US,CA">
		<!-- controls named shipping[country], shipping[address1], …, from renderAddressHTML() or your own markup -->
	</franklin-address>
</form>
```

The element upgrades those controls in place, so the form still works if JavaScript is off or the
script fails. [`docs/examples/`](docs/examples/) shows this for plain HTML, Express, Next.js, and
Laravel. The [demo site](https://internachi.github.io/franklin/) documents every prop, attribute,
and event.

Every country submits the same names (`country`, `address1`, `address2`, `administrative_area`,
`locality`, `sublocality`, `postal_code`, `sorting_code`), and list fields submit codes, such as
`CA` for California or `13` for Tokyo.

Franklin adds no styles. Each part has a `franklin__*` class, required labels get
`franklin__label--required`, and `classNames` (or the element's `class-names` attribute) adds
your own, such as Tailwind's.

When a visitor presses Back after submitting, browsers often show the form empty. Franklin saves
the address for the tab when the page is hidden and puts it back only on a Back or Forward visit.

Found a country Franklin gets wrong? [Open an issue](https://github.com/InterNACHI/franklin/issues/new?template=address-format-issue.md).

## Development

Franklin uses npm and Node 24 (see `.node-version`).

- `npm ci` installs everything
- `npm run dev` serves the docs site, which reloads as you edit `src/`
- `npm test` runs the unit tests with Vitest
- `npm run test:browsers` runs the browser tests with Playwright (build first)
- `npm run check` runs lint, type checks, tests, build, and publint, as CI does
- `npm run build-data` regenerates `src/data/` from commerceguys/addressing

## Releasing

Bump the version in `package.json` in a pull request. After it merges, publish a GitHub release tagged
`v<version>` from `main` and let GitHub generate the notes; the Release workflow checks and publishes
it to npm. The docs site deploys to GitHub Pages on every push to `main`.
