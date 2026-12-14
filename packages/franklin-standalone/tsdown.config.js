import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';

// Resolve Preact from this package, since the bundled Franklin code that
// imports `react` lives in a sibling package that does not depend on Preact.
const preactCompat = fileURLToPath(import.meta.resolve('preact/compat'));

// The standalone build bundles Franklin and Preact into one browser script
// that sets `window.Franklin`, so it can be used on a page without React.
export default defineConfig({
	entry: { index: 'src/index.js' },
	format: ['esm', 'umd'],
	platform: 'browser',
	target: 'es2020',
	sourcemap: true,
	minify: true,
	globalName: 'FranklinStandalone',
	deps: {
		alwaysBundle: ['@internachi/franklin'],
		onlyBundle: ['@internachi/franklin', 'preact'],
	},
	alias: {
		react: preactCompat,
		'react-dom': preactCompat,
	},
});
