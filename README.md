# Franklin

[Try out the demo](https://internachi.github.io/franklin/)

Franklin is a universal address input for the modern web. It is a **work-in-progress
project** and should not be used or relied on in any way yet!

Franklin does not apply any styling to your components by default. You can target each
element by a class name like `franklin__label` or apply your own CSS classes if you're
using something like [Tailwind](https://tailwindcss.com/).

## 🚨 Feedback Encouraged 🚨

If you live in a country where you regularly have to fight with address inputs, we'd love
your feedback. Please [try out the demo](https://internachi.github.io/franklin/) and 
[submit an issue](https://github.com/InterNACHI/franklin/issues) or 
[join a discussion](https://github.com/InterNACHI/franklin/discussions) if you find something
that doesn't work as you would expect!

## Packages

### `@internachi/franklin`

One package, three entry points:

- `@internachi/franklin` exports the React `<Address>` component.
- `@internachi/franklin/element` registers a `<franklin-address>` custom element for pages
  without React. It renders plain inputs inside your form, so they submit and validate with it.
- `@internachi/franklin/core` exports the framework-neutral rules both are built on, such as
  `getAddressForm()`, `normalizeField()`, and `validateField()`.

Without a build step, paste one script tag:

```html
<script src="https://unpkg.com/@internachi/franklin/dist/element.umd.js"></script>
```

With a bundler:

```html
<script type="module">import '@internachi/franklin/element';</script>

<form method="post">
	<franklin-address name="shipping" country="US" section="shipping"></franklin-address>
</form>
```

Country formats and subdivision codes come from
[commerceguys/addressing](https://github.com/commerceguys/addressing), the library behind
[Laravel Addressing](https://github.com/glhd/laravel-addressing), so a server using either one
accepts what Franklin submits.

Put real inputs inside `<franklin-address>` and the element upgrades them, so the form still
works if JavaScript is off or the script fails. [`docs/examples/`](docs/examples/) shows this for
plain HTML, Express, Next.js, and PHP, using `renderAddressHTML()` and `validateAddress()` from
`@internachi/franklin/core` on the server.

When a visitor presses Back after submitting, browsers often show the form empty or with the
server's old values. Franklin saves the address for the tab when the page is hidden and puts it
back only on a Back or Forward visit. A controlled React `<Address>` leaves that to your state.

## TODO:

- More styling control at an input-by-input level
- Translated labels and validation messages out of the box
- Adopt the browser Autofill Event when it ships, so autofill works when the country changes

## Development

Franklin uses [pnpm](https://pnpm.io/) workspaces and Node 24 (see `.node-version`).

- `pnpm install` installs everything
- `pnpm dev` rebuilds the packages on change and serves the docs site
- `pnpm test` runs the test suite with Vitest
- `pnpm lint` lints with oxlint
- `pnpm build` builds the packages and the docs site
- `pnpm build-data` regenerates `packages/franklin/src/data/` from commerceguys/addressing

## Releasing

Releases use [Changesets](https://github.com/changesets/changesets). Run `pnpm changeset` to describe a
change in a pull request. Once merged, a "Version Packages" pull request collects pending changesets, and
merging that one publishes both packages to npm from GitHub Actions. The docs site deploys to GitHub Pages
on every push to `main`.
