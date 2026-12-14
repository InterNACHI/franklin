# Franklin

Franklin is a universal mailing address input that renders the right address fields, labels, required rules, and subdivision lists for each country. Its data comes from commerceguys/addressing, the library galahad/laravel-addressing uses on the server, plus Franklin's own overrides.

## Layout

This is a pnpm workspaces monorepo.

- `packages/franklin` (`@internachi/franklin`) is TypeScript, built with tsdown to ESM (with types) and UMD. It has three entry points:
  - `src/core/` is the framework-neutral core (`@internachi/franklin/core`): `getAddressForm()` turns an address into rows, labels, required flags, autocomplete tokens, and subdivision options; `validate.ts` normalizes and checks postal codes; `detect.ts` guesses the visitor's country.
  - `src/react/Address.tsx` is the React component (`@internachi/franklin`).
  - `src/element/FranklinAddress.ts` is the `<franklin-address>` custom element (`@internachi/franklin/element`).
- `packages/franklin/src/data/` is generated, committed data in a compact text format that `scripts/build-data/encode.mjs` documents and `src/core/data.ts` decodes. `countries.ts` holds every country's format plus the US and Canadian region lists, so the base bundle stays small for those visitors. `subdivisions/` holds one module per other country with all of its lists, which the ES build loads when someone picks that country. The UMD builds include every country's region list but not the lists below them. Do not edit it by hand.
- `docs` is the demo site (Vite), published to GitHub Pages at https://internachi.github.io/franklin under the `/franklin/` base path.
- `scripts/build-data/` regenerates `src/data/`. It reads a pinned commerceguys/addressing release (parsing its PHP format table, so no PHP is needed), postal code examples from Google, and time zones from IANA, and caches downloads in the ignored `data/` directory. `overrides.mjs` holds Franklin's label and ordering fixes; keep fields and subdivision codes identical to commerceguys so servers agree.

`docs` imports the built component from `packages/franklin/dist`. `pnpm build` builds packages in dependency order; when running the docs alone, build `@internachi/franklin` first.

## Toolchain

Use Node 24 (`.node-version`) and the pnpm version in `package.json`'s `packageManager` field. In Amp orbs, `.agents/setup` installs that Node into `~/.local/bin`, which comes first on `PATH`, installs pnpm if the orb's version differs, installs dependencies, and builds `packages/franklin`.

## Commands

- `pnpm install --frozen-lockfile` installs dependencies.
- `pnpm test` runs the Vitest suite (`packages/*/src/**/*.test.*`, jsdom).
- `pnpm lint` lints with oxlint.
- `pnpm build` builds both packages and the docs site.
- `pnpm -r typecheck` runs `tsc`.
- `pnpm check` runs lint, type checks, tests, build, and publint, as CI does. Run it before handing off a change.
- `pnpm test:browsers` runs `e2e/` with Playwright in Chromium, Firefox, and WebKit, on desktop and as iPhone and Android, against the built files, so run `pnpm build` first. CI runs it as a separate job. `.agents/setup` installs the browsers; elsewhere run `pnpm exec playwright install --with-deps chromium firefox webkit`.
- `pnpm test:devices` runs a smoke check of the checkout fixture on BrowserStack's real devices and old browsers (`e2e/devices/`), nightly in the Real devices workflow. Without `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY` it runs in local headless Chrome. Run `pnpm build` first.
- `pnpm dev` rebuilds the packages on change and serves the docs site.

Add or update tests in `packages/franklin/src` alongside the code they cover. Assert what a user sees for a given country, such as which fields, labels, and required markers render. Country-specific fixes go through `getAddressForm()` in `src/core/core.test.ts`.

## Address data

Leave `packages/franklin/src/data/` alone unless the task is to refresh address data or change `overrides.mjs`, and restore it if a command changes it by accident. To regenerate it in an orb, run:

```sh
NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 pnpm build-data
```

The orb needs the longer timeout to reach Google's servers. The first run downloads the commerceguys release and about 180 files from Google; later runs read the `data/` cache. To move to a newer commerceguys release, change `COMMERCEGUYS_VERSION` in `scripts/build-data/index.mjs` and review the `src/data/` diff.

## Run the demo

In an orb, `amp orb services ensure` starts the services in `.amp/services.yaml` and prints the demo's portal URL:

- `franklin` runs `tsdown --watch` and rebuilds `packages/franklin/dist` on source changes.
- `docs` runs the Vite dev server, which reloads when `dist` changes. The portal opens at `/franklin/`.

Check UI changes in the demo with agent-browser. Try several countries whose formats differ, such as US, GB, JP, and BR, because Franklin's job is per-country fields and labels.

## Releasing

Releases use Changesets. Add one with `pnpm changeset` for a change that users of the packages will notice. Merging the "Version Packages" pull request publishes to npm from GitHub Actions, and every push to `main` deploys the docs. Do not run `pnpm release` or `changeset publish` by hand unless asked.
