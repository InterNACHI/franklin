# Franklin

Franklin is a universal mailing address input that renders the right address fields, labels, required rules, and subdivision lists for each country. Its data comes from commerceguys/addressing, the library galahad/laravel-addressing uses on the server, plus Franklin's own overrides.

## Layout

This is one npm package, `@internachi/franklin`, at the repository root. It is TypeScript, built with tsdown to ESM (with types) and UMD, and has three entry points:

- `src/core/` is the framework-neutral core (`@internachi/franklin`, from `src/index.ts`): `getAddressForm()` turns an address into rows, labels, required flags, autocomplete tokens, and subdivision options; `validate.ts` normalizes and checks postal codes; `detect.ts` guesses the visitor's country; `server.ts` renders and validates on the server.
- `src/react/Address.tsx` is the React component (`@internachi/franklin/react`, from `src/react.ts`, marked `'use client'`).
- `src/element/FranklinAddress.ts` is the `<franklin-address>` custom element (`@internachi/franklin/element`). `dist/element.umd.js` is the single-script embed for unpkg.

Other folders:

- `src/data/` is generated, committed data in a compact text format that `scripts/build-data/encode.mjs` documents and `src/core/data.ts` decodes. `countries.ts` holds every country's format plus the US and Canadian region lists, so the base bundle stays small for those visitors. `subdivisions/` holds one module per other country with all of its lists, which the ES build loads when someone picks that country. The UMD builds include every country's region list but not the lists below them. Do not edit it by hand.
- `docs/` is the demo site (Vite), published to GitHub Pages at https://internachi.github.io/franklin under the `/franklin/` base path. Its Vite config aliases `@internachi/franklin` to `src/`, so it needs no separate build.
- `e2e/` holds the Playwright browser tests and the BrowserStack device smoke check. They run against the built `dist/` and `docs/dist/`.
- `scripts/build-data/` regenerates `src/data/`. It reads a pinned commerceguys/addressing release (parsing its PHP format table, so no PHP is needed), postal code examples from Google, and time zones from IANA, and caches downloads in the ignored `data/` directory. `overrides.mjs` holds Franklin's label and ordering fixes; keep fields and subdivision codes identical to commerceguys so servers agree.

## Toolchain

Use Node 24 (`.node-version`) and npm. In Amp orbs, `.agents/setup` installs that Node into `~/.local/bin`, which comes first on `PATH`, runs `npm ci`, builds, and installs the Playwright browsers.

## Commands

- `npm ci` installs dependencies.
- `npm test` runs the Vitest suite (`src/**/*.test.*`, jsdom).
- `npm run lint` lints with oxlint.
- `npm run typecheck` runs `tsc`.
- `npm run build` builds the package into `dist/` and the docs site into `docs/dist/`.
- `npm run check` runs lint, type checks, tests, build, and publint, as CI does. Run it before handing off a change.
- `npm run test:browsers` runs `e2e/` with Playwright in Chromium, Firefox, and WebKit, on desktop and as iPhone and Android, against the built files, so run `npm run build` first. CI runs it as a separate job. `.agents/setup` installs the browsers; elsewhere run `npx playwright install --with-deps chromium firefox webkit`.
- `npm run test:devices` runs a smoke check of the checkout fixture on BrowserStack's real devices and old browsers (`e2e/devices/`), nightly in the Real devices workflow. Without `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY` it runs in local headless Chrome. Run `npm run build` first.
- `npm run dev` serves the docs site, which reloads on source changes.

Add or update tests in `src/` alongside the code they cover. Assert what a user sees for a given country, such as which fields, labels, and required markers (`franklin__label--required`) render. Country-specific fixes go through `getAddressForm()` in `src/core/core.test.ts`.

## Address data

Leave `src/data/` alone unless the task is to refresh address data or change `overrides.mjs`, and restore it if a command changes it by accident. To regenerate it in an orb, run:

```sh
NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 npm run build-data
```

The orb needs the longer timeout to reach Google's servers. The first run downloads the commerceguys release and about 180 files from Google; later runs read the `data/` cache. To move to a newer commerceguys release, change `COMMERCEGUYS_VERSION` in `scripts/build-data/index.mjs` and review the `src/data/` diff.

## Run the demo

In an orb, `amp orb services ensure` starts the services in `.amp/services.yaml` and prints the demo's portal URL:

- `docs` runs the Vite dev server against `src/`, so edits reload without a build. The portal opens at `/franklin/`.

Check UI changes in the demo with agent-browser. Try several countries whose formats differ, such as US, GB, JP, and BR, because Franklin's job is per-country fields and labels.

## Releasing

Set the new version in `package.json` in a pull request. After it merges, publishing a GitHub release tagged `v<version>`, with GitHub's generated notes, publishes to npm from the Release workflow; a prerelease publishes under the `next` tag. Every push to `main` deploys the docs. Do not publish by hand or create releases unless asked.
