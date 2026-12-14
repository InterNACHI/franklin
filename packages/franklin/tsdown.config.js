import { defineConfig } from 'tsdown';

const shared = {
	platform: 'neutral',
	target: 'es2020',
	sourcemap: true,
	// Keep the classic `React.createElement` runtime so the bundle works with
	// any React the consumer provides (and with `preact/compat` in standalone).
	inputOptions: {
		transform: { jsx: 'react' },
	},
};

export default defineConfig([
	{
		...shared,
		entry: {
			index: 'src/index.mjs',
			'helpers/mappers': 'src/helpers/mappers.mjs',
			'models/Country': 'src/models/Country.mjs',
		},
		format: 'esm',
	},
	{
		...shared,
		entry: { index: 'src/index.mjs' },
		format: 'umd',
		globalName: 'Franklin',
		minify: true,
		clean: false,
		outputOptions: {
			globals: { react: 'React' },
		},
	},
]);
