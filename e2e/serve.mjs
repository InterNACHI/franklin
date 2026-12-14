// Serves built files, unchanged, for browser tests and manual device checks:
//
//   /franklin/   the docs demo (docs/dist), as published to GitHub Pages
//   /dist/       the published package files (dist)
//   /fixtures/   test pages in e2e/fixtures that load /dist/ with no bundler,
//                plus checkout-rendered.html, rendered with renderAddressHTML()
//                from the address in its ?value= (JSON, default US)
//
// Responses are no-store, so Back reloads the page, unless the URL has
// ?cache, which lets the browser keep the page in its back/forward cache.
// Playwright turns that cache off, so e2e/devices/smoke.mjs tests it.
//
// Run `npm run build` first. Listens on $PORT (default 4180) on all interfaces,
// so an orb portal, a phone, or a device cloud tunnel can reach it.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mounts = {
	'/franklin/': join(root, 'docs/dist'),
	'/dist/': join(root, 'dist'),
	'/fixtures/': join(root, 'e2e/fixtures'),
};
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.map': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.ico': 'image/x-icon',
};

function resolve(pathname) {
	for (const [prefix, dir] of Object.entries(mounts)) {
		if (pathname.startsWith(prefix)) {
			const file = join(dir, normalize(pathname.slice(prefix.length)).replace(/^(\.\.[/\\])+/, ''));
			try {
				return statSync(file).isDirectory() ? join(file, 'index.html') : file;
			} catch {
				return null;
			}
		}
	}
	return null;
}

// checkout.html with its hand-written fields replaced by what the package's
// renderAddressHTML() gives a server, which the element upgrades in place.
async function renderedCheckout(value) {
	const { createAddress, loadSubdivisions, renderAddressHTML } = await import(new URL('../dist/index.js', import.meta.url));
	const page = readFileSync(join(root, 'e2e/fixtures/checkout.html'), 'utf8');
	await loadSubdivisions(createAddress(value));
	const fields = renderAddressHTML(value, { name: 'shipping', section: 'shipping', refreshButton: true });
	return page.replace(/(<franklin-address [^>]*>)[\s\S]*?(<\/franklin-address>)/, `$1${ fields }$2`);
}

createServer(async (request, response) => {
	const { pathname, searchParams } = new URL(request.url, 'http://localhost');
	const cache = searchParams.has('cache') ? 'private, max-age=0' : 'no-store';
	if ('/fixtures/checkout-rendered.html' === pathname) {
		try {
			const value = JSON.parse(searchParams.get('value') || '{"country":"US"}');
			response.writeHead(200, { 'content-type': types['.html'], 'cache-control': cache }).end(await renderedCheckout(value));
		} catch (error) {
			// Fail the request, not the server and every test after it.
			response.writeHead(500, { 'content-type': 'text/plain' }).end(String(error?.stack ?? error));
		}
		return;
	}
	const file = resolve(decodeURIComponent(pathname));
	try {
		statSync(file);
	} catch {
		response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
		return;
	}
	response.writeHead(200, {
		'content-type': types[extname(file)] ?? 'application/octet-stream',
		'cache-control': cache,
	});
	createReadStream(file).pipe(response);
}).listen(Number(process.env.PORT ?? 4180), '0.0.0.0');
