# Franklin

Franklin is a universal mailing address input: a React component that renders the right address fields, labels, and required rules for each country, using Google's libaddressinput data.

## Layout

This is a pnpm workspaces monorepo.

- `packages/franklin` (`@internachi/franklin`) is the React component, built with tsdown to ESM and UMD. `src/components/Address.jsx` is the entry point; `src/models/Country.mjs` decodes per-country data; `src/helpers/` holds field mapping, class names, autocomplete, and country autodetection.
- `packages/franklin/data.json` is generated, committed address data for every country. Do not edit it by hand.
- `packages/franklin-standalone` (`@internachi/franklin-standalone`) bundles the component with Preact and exposes a global `Franklin(element, options)` for sites without React.
- `docs` is the demo site (Vite), published to GitHub Pages at https://internachi.github.io/franklin under the `/franklin/` base path.
- `scripts/build-data/` holds the Node scripts that regenerate `data.json`. They download from Google and cache responses in the ignored `data/` directory.

`franklin-standalone` and `docs` import the built component from `packages/franklin/dist`. `pnpm build` builds packages in dependency order; when running the docs alone, build `@internachi/franklin` first.

## Toolchain

Use Node 24 (`.node-version`) and the pnpm version in `package.json`'s `packageManager` field. In Amp orbs, `.agents/setup` installs that Node into `~/.local/bin`, which comes first on `PATH`, installs pnpm if the orb's version differs, installs dependencies, and builds `packages/franklin`.

## Commands

- `pnpm install --frozen-lockfile` installs dependencies.
- `pnpm test` runs the Vitest suite (`packages/*/src/**/*.test.*`, jsdom).
- `pnpm lint` lints with oxlint.
- `pnpm build` builds both packages and the docs site.
- `pnpm check` runs lint, tests, build, and publint, as CI does. Run it before handing off a change.
- `pnpm dev` rebuilds the packages on change and serves the docs site.

Add or update tests in `packages/franklin/src` alongside the code they cover. Assert what a user sees for a given country, such as which fields, labels, and required markers render.

## Address data

Leave `packages/franklin/data.json` alone unless the task is to refresh address data, and restore it if a command changes it by accident. To regenerate it in an orb, run:

```sh
NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 pnpm build-data
```

The orb needs the longer timeout to reach Google's servers. The first run downloads about 250 files; later runs read the `data/` cache. Review the `data.json` diff, because upstream data changes over time.

## Run the demo

In an orb, `amp orb services ensure` starts the services in `.amp/services.yaml` and prints the demo's portal URL:

- `franklin` runs `tsdown --watch` and rebuilds `packages/franklin/dist` on source changes.
- `docs` runs the Vite dev server, which reloads when `dist` changes. The portal opens at `/franklin/`.

Check UI changes in the demo with agent-browser. Try several countries whose formats differ, such as US, GB, JP, and BR, because Franklin's job is per-country fields and labels.

## Releasing

Releases use Changesets. Add one with `pnpm changeset` for a change that users of the packages will notice. Merging the "Version Packages" pull request publishes to npm from GitHub Actions, and every push to `main` deploys the docs. Do not run `pnpm release` or `changeset publish` by hand unless asked.
