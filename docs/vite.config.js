import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const source = path => fileURLToPath(new URL(`../src/${ path }`, import.meta.url));

// Served from https://internachi.github.io/franklin/. The demo imports
// Franklin from source, so edits show up without a separate build.
export default defineConfig({
	base: '/franklin/',
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: [
			{ find: /^@internachi\/franklin$/, replacement: source('index.ts') },
			{ find: /^@internachi\/franklin\/element$/, replacement: source('element.ts') },
			{ find: /^@internachi\/franklin\/core$/, replacement: source('core-entry.ts') },
		],
	},
	build: {
		rollupOptions: {
			input: {
				main: fileURLToPath(new URL('./index.html', import.meta.url)),
				element: fileURLToPath(new URL('./element.html', import.meta.url)),
			},
		},
	},
});
