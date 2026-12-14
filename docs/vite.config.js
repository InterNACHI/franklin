import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Served from https://internachi.github.io/franklin/
export default defineConfig({
	base: '/franklin/',
	plugins: [react(), tailwindcss()],
	build: {
		rollupOptions: {
			input: {
				main: fileURLToPath(new URL('./index.html', import.meta.url)),
				element: fileURLToPath(new URL('./element.html', import.meta.url)),
			},
		},
	},
});
