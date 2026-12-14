import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Served from https://internachi.github.io/franklin/
export default defineConfig({
	base: '/franklin/',
	plugins: [react(), tailwindcss()],
});
