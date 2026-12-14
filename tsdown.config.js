import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';

const shared = {
	platform: 'neutral',
	target: 'es2022',
	inputOptions: {
		transform: { jsx: 'react-jsx' },
	},
};

export default defineConfig([
	{
		...shared,
		entry: {
			index: 'src/index.ts',
			react: 'src/react.ts',
			element: 'src/element.ts',
		},
		format: 'esm',
		dts: true,
		sourcemap: true,
	},
	// The single-script embed for pages without a build step. One script
	// can't load chunks, so it skips lists below the top level, such as
	// Chilean comunas, and those fields stay free text.
	{
		...shared,
		entry: { element: 'src/element.ts' },
		format: 'umd',
		globalName: 'FranklinElement',
		minify: true,
		clean: false,
		dts: false,
		alias: {
			'./subdivision-loader': fileURLToPath(new URL('./src/core/subdivision-loader.umd.ts', import.meta.url)),
		},
	},
]);
