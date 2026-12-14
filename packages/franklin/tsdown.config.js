import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';

const shared = {
	platform: 'neutral',
	target: 'es2022',
	sourcemap: true,
	// Keep the classic `React.createElement` runtime so the bundle works with
	// any React the consumer provides (and with `preact/compat` in standalone).
	inputOptions: {
		transform: { jsx: 'react' },
	},
};

// A single UMD script cannot load chunks, so the UMD builds skip loading
// lists below the top level, such as Chilean comunas, and those fields stay
// free text.
const umd = {
	...shared,
	format: 'umd',
	minify: true,
	clean: false,
	dts: false,
	alias: {
		'./subdivision-loader': fileURLToPath(new URL('./src/core/subdivision-loader.umd.ts', import.meta.url)),
	},
};

export default defineConfig([
	{
		...shared,
		entry: {
			index: 'src/index.ts',
			core: 'src/core-entry.ts',
			element: 'src/element.ts',
		},
		format: 'esm',
		dts: true,
	},
	{
		...umd,
		entry: { index: 'src/index.ts' },
		globalName: 'Franklin',
		outputOptions: {
			globals: { react: 'React' },
		},
	},
	{
		...umd,
		entry: { element: 'src/element.ts' },
		globalName: 'FranklinElement',
	},
]);
